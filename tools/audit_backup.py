#!/usr/bin/env python3
"""Read-only audit of La Forja backups. No network or extraction."""
import argparse
import collections
import decimal
import hashlib
import json
from pathlib import Path
import re
import sys
import zipfile


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'Duplicate JSON key')
        result[key] = value
    return result


def invalid_number(_):
    raise ValueError('Non-finite JSON number')


def parse_json(data):
    return json.loads(data, object_pairs_hook=unique_object,
                      parse_int=decimal.Decimal, parse_float=decimal.Decimal,
                      parse_constant=invalid_number)


def digest(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        h.update(chunk)
    return h.hexdigest()


def pointer(key):
    return str(key).replace('~', '~0').replace('/', '~1')


def walk(value, path=''):
    yield path, value
    if isinstance(value, dict):
        for k, v in value.items():
            yield from walk(v, path + '/' + pointer(k))
    elif isinstance(value, list):
        for i, v in enumerate(value):
            yield from walk(v, path + '/' + str(i))


def schema(value):
    paths = collections.defaultdict(collections.Counter)
    def visit(v, p):
        kind = 'number' if isinstance(v, decimal.Decimal) else type(v).__name__
        paths[p][kind] += 1
        if isinstance(v, dict):
            for k, item in v.items():
                key = '*' if re.fullmatch(r'[0-9a-fA-F-]{36}', k) else pointer(k)
                visit(item, p + '/' + key)
        elif isinstance(v, list):
            for item in v:
                visit(item, p + '/*')
    visit(value, '')
    return dict(sorted(paths.items()))


def differences(a, b, path=''):
    if type(a) is not type(b):
        yield path or '/'
    elif isinstance(a, dict):
        for k in sorted(a.keys() | b.keys()):
            p = path + '/' + pointer(k)
            if k not in a or k not in b:
                yield p
            else:
                yield from differences(a[k], b[k], p)
    elif isinstance(a, list):
        if len(a) != len(b):
            yield path or '/'
        for i, (x, y) in enumerate(zip(a, b)):
            yield from differences(x, y, path + '/' + str(i))
    elif a != b:
        yield path or '/'


def inspect_backup(path):
    path = Path(path)
    hashes, warnings = {}, []
    with path.open('rb') as f:
        file_hash = digest(f)
    if path.suffix.lower() == '.json':
        profile = parse_json(path.read_bytes())
        index = []
        warnings.append('JSON only: binary media cannot be verified')
        complete = False
    else:
        complete = True
        with zipfile.ZipFile(path, 'r') as z:
            members = z.infolist()
            names = [m.filename for m in members]
            require(len(names) == len(set(names)), 'Duplicate ZIP member')
            for m in members:
                n = m.filename
                require(not n.startswith('/') and '\\' not in n and ':' not in n and all(p not in ('', '.', '..') for p in n.split('/')), 'Unsafe ZIP path')
                require(not m.is_dir(), 'Unexpected ZIP directory entry')
                require(not m.flag_bits & 1, 'Encrypted ZIP member')
                if m.compress_type != zipfile.ZIP_STORED:
                    warnings.append('Compressed member: not compatible with current browser importer')
                with z.open(m, 'r') as stream:
                    hashes[n] = digest(stream)  # reads to EOF, verifies CRC
            require('profile.json' in hashes and 'media-index.json' in hashes, 'Missing ZIP manifest')
            profile = parse_json(z.read('profile.json'))
            index = parse_json(z.read('media-index.json'))
    require(isinstance(profile, dict), 'Profile is not an object')
    require(isinstance(index, list), 'Media index is not a list')
    media = {}
    for i, item in enumerate(index):
        require(isinstance(item, dict), 'Invalid media index item')
        mid = item.get('id')
        require(isinstance(mid, str) and mid and mid not in media, 'Invalid or duplicate media ID')
        require(item.get('path') == 'media/' + mid and item['path'] in hashes, 'Missing or invalid media file at index ' + str(i))
        require(isinstance(item.get('name'), str) and isinstance(item.get('type'), str), 'Invalid media metadata')
        media[mid] = item['path']
    if complete:
        extra = set(hashes) - {'profile.json', 'media-index.json'} - set(media.values())
        if extra:
            warnings.append('Unindexed ZIP members: ' + str(len(extra)))
    media_refs = [(p, v) for p, v in walk(profile) if p.endswith('/imageId') and isinstance(v, str) and v]
    errors = []
    if complete:
        errors.extend('Missing image: ' + p for p, v in media_refs if v not in media)
    if 'campaigns' in profile:
        campaigns = profile['campaigns']
        require(isinstance(campaigns, list) and campaigns, 'Invalid campaigns list')
    else:
        require(isinstance(profile.get('entries'), list), 'Unknown profile format')
        campaigns = [profile]
        warnings.append('Legacy single-campaign JSON/profile')
    checked = 0
    counts = collections.Counter()
    def records(value, path):
        require(isinstance(value, list), 'Expected list: ' + path)
        result = {}
        for i, item in enumerate(value):
            require(isinstance(item, dict), 'Expected object: ' + path)
            ident = item.get('id')
            if not isinstance(ident, str) or not ident:
                errors.append('Missing ID: ' + path + '/' + str(i))
            elif ident in result:
                errors.append('Duplicate ID: ' + path + '/' + str(i))
            else:
                result[ident] = item
        return result
    def ref(value, targets, path):
        nonlocal checked
        if value is None or value == '':
            return
        checked += 1
        if not isinstance(value, str) or value not in targets:
            errors.append('Broken reference: ' + path)
    def refs(values, targets, path):
        require(isinstance(values, list), 'Expected reference list: ' + path)
        for i, value in enumerate(values):
            ref(value, targets, path + '/' + str(i))
    def link(item, field, targets, path):
        ref(item.get(field), targets, path + '/' + field)
    def links(item, field, targets, path):
        refs(item.get(field, []), targets, path + '/' + field)
    def collection(obj, key, path):
        value = obj.get(key, [])
        result = records(value, path + '/' + key)
        counts[key] += len(value)
        return result
    def cycles(items, parent, path):
        for ident in items:
            visited, cursor = set(), ident
            while isinstance(cursor, str) and cursor in items:
                if cursor in visited:
                    errors.append('Parent cycle: ' + path)
                    return
                visited.add(cursor)
                cursor = items[cursor].get(parent)
    if 'campaigns' in profile:
        all_campaigns = records(campaigns, '/campaigns')
        if not profile.get('activeCampaignId'):
            errors.append('Missing active campaign ID')
        link(profile, 'activeCampaignId', all_campaigns, '')
    for i, c in enumerate(campaigns):
        p = '/campaigns/' + str(i)
        require(isinstance(c, dict), 'Invalid campaign')
        if not isinstance(c.get('entries'), list):
            errors.append('Missing entries list: ' + p)
        if c.get('version') == 8:
            for key in ('atlas','world','history','diary','players','gameCalendar','calendarEvents','dice','session','trash','auth'):
                if key not in c: errors.append('Missing v8 section: '+p+'/'+key)
        entries = collection(c, 'entries', p)
        history, diary, atlas, world = (c.get(k, {}) for k in ('history','diary','atlas','world'))
        require(all(isinstance(x, dict) for x in (history,diary,atlas,world)), 'Invalid campaign section')
        chapters = collection(history, 'chapters', p+'/history')
        events = collection(history, 'events', p+'/history')
        missions = collection(diary, 'missions', p+'/diary')
        scenes = collection(atlas, 'scenes', p+'/atlas')
        sheets = collection(atlas, 'markerSheets', p+'/atlas')
        players = collection(c, 'players', p)
        chars = collection(world, 'characters', p+'/world')
        creatures = collection(world, 'creatures', p+'/world')
        categories = collection(world, 'creatureCategories', p+'/world')
        orgs = collection(world, 'organisations', p+'/world')
        types = {'creature': creatures, 'character': chars, 'organisation': orgs}
        markers, milestones, markers_by_scene = {}, {}, {}
        for j, scene in enumerate(scenes.values()):
            sp = p+'/atlas/scenes/'+str(j)
            local = collection(scene, 'markers', sp)
            collection(scene, 'objects', sp); collection(scene, 'fogZones', sp)
            require(isinstance(scene.get('fogStrokes', []),list), 'Invalid fog strokes: '+sp)
            counts['fogStrokes'] += len(scene.get('fogStrokes', []))
            if scene.get('mapProject') is not None:
                require(isinstance(scene['mapProject'],dict), 'Invalid map project: '+sp)
                counts['mapProjects'] += 1
                collection(scene['mapProject'],'elements',sp+'/mapProject')
            if markers.keys() & local.keys(): errors.append('Duplicate marker ID across scenes: '+sp)
            markers.update(local)
            markers_by_scene[scene['id']] = local
        for j, mission in enumerate(missions.values()):
            milestones[mission['id']] = collection(mission, 'milestones', p+'/diary/missions/'+str(j))
        collection(c,'trash',p); collection(atlas,'customCategories',p+'/atlas')
        cycles(entries, 'parentId', p+'/entries')
        cycles(scenes, 'parentSceneId', p+'/atlas/scenes')
        for j, entry in enumerate(entries.values()):
            ep=p+'/entries/'+str(j)
            link(entry,'parentId',entries,ep); link(entry,'chapterId',chapters,ep); link(entry,'diaryMissionId',missions,ep)
            for k, conn in enumerate(entry.get('connections', [])): link(conn,'targetId',entries,ep+'/connections/'+str(k))
            for k, item in enumerate(entry.get('obtainableItems', [])): link(item,'relatedId',entries,ep+'/obtainableItems/'+str(k))
        for j, event in enumerate(events.values()):
            ep=p+'/history/events/'+str(j)
            link(event,'chapterId',chapters,ep); links(event,'requirementIds',events,ep); links(event,'linkedEntryIds',entries,ep); links(event,'linkedSceneIds',scenes,ep)
            # Composite scene::marker references, verified by scope below.
            composite = {sid+'::'+mid for sid, mm in markers_by_scene.items() for mid in mm}
            links(event,'linkedMarkerRefs',composite,ep)
        def worldref(item, path):
            if item.get('worldRefId'):
                ref(item['worldRefId'],types.get(item.get('worldRefType'),{}),path+'/worldRefId')
        for j, scene in enumerate(scenes.values()):
            sp=p+'/atlas/scenes/'+str(j)
            link(scene,'parentSceneId',scenes,sp); link(scene,'unlockEventId',events,sp); link(scene,'dmEntryId',entries,sp); links(scene,'dmEntryIds',entries,sp); link(scene,'dmSourceMarkerId',markers,sp); worldref(scene,sp)
            for k, marker in enumerate(scene.get('markers', [])):
                mp=sp+'/markers/'+str(k)
                link(marker,'targetSceneId',scenes,mp); link(marker,'unlockEventId',events,mp); link(marker,'primaryEntryId',entries,mp); links(marker,'relatedEntryIds',entries,mp); link(marker,'internalSheetId',sheets,mp); worldref(marker,mp)
                for r, dr in enumerate(marker.get('diaryRefs', [])):
                    dp=mp+'/diaryRefs/'+str(r)
                    link(dr,'missionId',missions,dp); link(dr,'milestoneId',milestones.get(dr.get('missionId'),{}),dp)
        for j, sheet in enumerate(sheets.values()):
            sp=p+'/atlas/markerSheets/'+str(j)
            if sheet.get('orphanedAt') and sheet.get('markerId') not in markers:
                warnings.append('Detached marker sheet: '+sp)
            else: link(sheet,'markerId',markers,sp)
        def requirements(item, field, path):
            valid = {'m:'+x for x in missions} | {'e:'+x for x in events} | {'h:'+mid+':'+hid for mid, hs in milestones.items() for hid in hs}
            links(item,field,valid,path)
        for j, mission in enumerate(missions.values()):
            mp=p+'/diary/missions/'+str(j)
            link(mission,'chapterId',chapters,mp); link(mission,'entryId',entries,mp)
            for field, targets in [('atlasSceneIds',scenes),('atlasMarkerIds',markers),('historyEventIds',events),('objectEntryIds',entries)]: links(mission,field,targets,mp)
            for field in ('appearRequirements','continueRequirements','completeRequirements'): requirements(mission,field,mp)
            for k, h in enumerate(mission.get('milestones',[])):
                hp=mp+'/milestones/'+str(k)
                requirements(h,'requirements',hp)
                for field, targets in [('atlasSceneId',scenes),('atlasMarkerId',markers),('historyEventId',events),('notebookEntryId',entries)]: link(h,field,targets,hp)
        for j, creature in enumerate(creatures.values()): link(creature,'categoryId',categories,p+'/world/creatures/'+str(j))
        for j, org in enumerate(orgs.values()):
            op=p+'/world/organisations/'+str(j)
            members=collection(org,'members',op); levels=collection(org,'hierarchyLevels',op)
            for k, member in enumerate(members.values()):
                mp=op+'/members/'+str(k)
                link(member,'characterId',chars,mp); link(member,'levelId',levels,mp); link(member,'parentMemberId',members,mp); links(member,'parentMemberIds',members,mp)
            for k, obj in enumerate(collection(org,'objects',op).values()):
                xp=op+'/objects/'+str(k); link(obj,'notebookEntryId',entries,xp); links(obj,'memberIds',members,xp)
        for j, event in enumerate(collection(c,'calendarEvents',p).values()): link(event,'entryId',entries,p+'/calendarEvents/'+str(j))
        for field in ('currentSceneId','projectionSceneId'): link(atlas,field,scenes,p+'/atlas')
        link(atlas,'publicMerchantEntryId',entries,p+'/atlas')
        links(atlas,'collapsedSceneIds',scenes,p+'/atlas')
        links(c.get('session',{}),'pinnedMissionIds',missions,p+'/session')
        battle=atlas.get('battle',{}); link(battle,'sceneId',scenes,p+'/atlas/battle'); links(battle,'markerIds',markers_by_scene.get(battle.get('sceneId'),{}),p+'/atlas/battle'); links(battle,'playerIds',players,p+'/atlas/battle')
    report = {'format': 'zip' if complete else 'json', 'sha256': file_hash,
              'campaigns': len(campaigns), 'counts': dict(counts), 'references_checked': checked,
              'image_references': len(media_refs), 'unique_image_references': len({v for _,v in media_refs}),
              'media_count': len(media), 'member_sha256': hashes,
              'schema': schema(profile), 'errors': errors, 'warnings': sorted(set(warnings))}
    return profile, index, report


def compare_backups(first, second):
    a, ai, ar = inspect_backup(first)
    b, bi, br = inspect_backup(second)
    changes = list(differences(a,b))
    # Index order is not meaningful; preserve every metadata field by ID.
    index_changes = list(differences({x['id']:x for x in ai},{x['id']:x for x in bi}))
    ah, bh = ar['member_sha256'], br['member_sha256']
    binary_changes = [k for k in sorted(ah.keys() | bh.keys()) if k not in ('profile.json','media-index.json') and ah.get(k)!=bh.get(k)]
    return {'equal': not (changes or index_changes or binary_changes or ar['errors'] or br['errors']) and ar['format']==br['format'],
            'profile_changes': changes, 'media_index_changes': index_changes, 'binary_changes': binary_changes,
            'source_errors': ar['errors'], 'candidate_errors': br['errors'], 'source_warnings': ar['warnings'], 'candidate_warnings': br['warnings']}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup'); parser.add_argument('--compare', metavar='CANDIDATE')
    args=parser.parse_args()
    try:
        report=compare_backups(args.backup,args.compare) if args.compare else inspect_backup(args.backup)[2]
        print(json.dumps(report,ensure_ascii=True,indent=2))
        return 0 if (report['equal'] if args.compare else not report['errors']) else 1
    except (OSError,ValueError,TypeError,KeyError,AttributeError,RuntimeError,zipfile.BadZipFile) as exc:
        print(json.dumps({'fatal':str(exc)},ensure_ascii=True))
        return 2


if __name__ == '__main__':
    sys.exit(main())
