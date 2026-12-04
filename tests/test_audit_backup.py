import copy
import importlib.util
import json
from pathlib import Path
import struct
import tempfile
import unittest
import zipfile

SPEC = importlib.util.spec_from_file_location('audit_backup', Path(__file__).resolve().parents[1] / 'tools' / 'audit_backup.py')
audit = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(audit)


def fixture():
    return {'version': 5, 'activeCampaignId': 'c1', 'campaigns': [
        {'id': 'c1', 'entries': [{'id': 'e1', 'description': 'Texto de prueba', 'future': {'custom': [1, False, None]}, 'connections': [{'targetId': 'e2'}]}, {'id': 'e2', 'parentId': 'e1'}],
         'atlas': {'scenes': [{'id': 's1', 'imageId': 'im1', 'markers': [{'id': 'mk1', 'primaryEntryId': 'e1', 'internalSheetId': 'sh1', 'diaryRefs': [{'missionId': 'm1', 'milestoneId': 'h1'}]}], 'fogStrokes': [{'x': 0.1}], 'mapProject': {'elements': [{'id': 'el1'}]}}], 'markerSheets': [{'id': 'sh1', 'markerId': 'mk1'}]},
         'history': {'chapters': [{'id': 'ch1'}], 'events': [{'id': 'ev1', 'chapterId': 'ch1', 'linkedMarkerRefs': ['s1::mk1']}]},
         'diary': {'missions': [{'id': 'm1', 'chapterId': 'ch1', 'entryId': 'e1', 'atlasMarkerIds': ['mk1'], 'completeRequirements': ['e:ev1'], 'milestones': [{'id': 'h1', 'requirements': ['e:ev1']}]}]},
         'trash': [{'id': 't1', 'payload': {'item': {'imageId': 'im1'}}}]},
        {'id': 'c2', 'entries': [{'id': 'e3'}]}]}


class BackupTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.profile = fixture()
        self.index = [{'id': 'im1', 'path': 'media/im1', 'name': 'demo.png', 'type': 'image/png'}]

    def write(self, name='test.zip', profile=None, index=None, blob=b'fixture-image', raw=None, extras=None, method=zipfile.ZIP_STORED):
        path = self.root / name
        with zipfile.ZipFile(path, 'w', compression=method) as z:
            z.writestr('profile.json', raw if raw is not None else json.dumps(self.profile if profile is None else profile))
            z.writestr('media-index.json', json.dumps(self.index if index is None else index))
            if blob is not None: z.writestr('media/im1', blob)
            for k, v in (extras or []): z.writestr(k,v)
        return path

    def report(self, **kw):
        return audit.inspect_backup(self.write(**kw))[2]

    def test_valid(self):
        r=self.report()
        self.assertEqual(r['errors'],[])
        self.assertEqual(r['warnings'],[])
        self.assertEqual(r['campaigns'],2)
        self.assertEqual(r['image_references'],2)
        self.assertIn('/campaigns/*/entries/*/future/custom/*',r['schema'])
        self.assertEqual(r['counts']['fogStrokes'],1)

    def test_missing_image_file(self):
        with self.assertRaises(ValueError): self.report(blob=None)

    def test_missing_index_reference(self):
        r=self.report(index=[],blob=None)
        self.assertEqual(sum('Missing image' in x for x in r['errors']),2)

    def test_duplicate_media_id(self):
        with self.assertRaises(ValueError): self.report(index=self.index*2)

    def test_duplicate_json_key(self):
        with self.assertRaises(ValueError): self.report(raw='{"entries":[],"entries":[]}')

    def test_invalid_json_number(self):
        with self.assertRaises(ValueError): self.report(raw='{"entries":[],"x":NaN}')

    def test_unsafe_path(self):
        with self.assertRaises(ValueError): self.report(extras=[('../unsafe',b'x')])

    def test_duplicate_zip_member(self):
        with self.assertWarns(UserWarning): path=self.write(extras=[('media/im1',b'duplicate')])
        with self.assertRaises(ValueError): audit.inspect_backup(path)

    def test_crc_damage(self):
        path=self.write()
        with zipfile.ZipFile(path) as z: offset=z.getinfo('media/im1').header_offset
        with path.open('r+b') as f:
            f.seek(offset+26); nl,el=struct.unpack('<HH',f.read(4));f.seek(offset+30+nl+el);f.write(b'X')
        with self.assertRaises(zipfile.BadZipFile): audit.inspect_backup(path)

    def test_compression_warning(self):
        r=self.report(method=zipfile.ZIP_DEFLATED)
        self.assertTrue(r['warnings']);self.assertFalse(r['errors'])

    def test_campaign_scope(self):
        self.profile['campaigns'][0]['entries'][0]['connections'][0]['targetId']='e3'
        self.assertTrue(any('connections' in x for x in self.report()['errors']))

    def test_duplicate_id(self):
        self.profile['campaigns'][0]['entries'].append({'id':'e1'})
        self.assertTrue(any('Duplicate ID' in x for x in self.report()['errors']))

    def test_parent_cycle(self):
        self.profile['campaigns'][0]['entries'][0]['parentId']='e2'
        self.assertTrue(any('Parent cycle' in x for x in self.report()['errors']))

    def test_requirement_scope(self):
        self.profile['campaigns'][0]['diary']['missions'][0]['completeRequirements']=['h:m1:missing']
        self.assertTrue(any('completeRequirements' in x for x in self.report()['errors']))

    def test_marker_composite_scope(self):
        self.profile['campaigns'][0]['history']['events'][0]['linkedMarkerRefs']=['wrong::mk1']
        self.assertTrue(any('linkedMarkerRefs' in x for x in self.report()['errors']))

    def test_profile_only(self):
        path=self.root/'profile.json';path.write_text(json.dumps(self.profile),encoding='utf-8')
        r=audit.inspect_backup(path)[2]
        self.assertEqual(r['format'],'json');self.assertTrue(r['warnings']);self.assertFalse(r['errors'])

    def test_roundtrip(self):
        a=self.write('a.zip'); b=self.write('b.zip',raw=json.dumps(self.profile,sort_keys=True,indent=2))
        self.assertTrue(audit.compare_backups(a,b)['equal'])

    def test_field_loss(self):
        a=self.write('a.zip'); b=copy.deepcopy(self.profile);del b['campaigns'][0]['entries'][0]['future']
        r=audit.compare_backups(a,self.write('b.zip',profile=b))
        self.assertFalse(r['equal']);self.assertIn('/campaigns/0/entries/0/future',r['profile_changes'])

    def test_array_order_and_type(self):
        a=self.write('a.zip'); b=copy.deepcopy(self.profile); b['campaigns'][0]['entries'][0]['future']['custom']=[False,1,None]
        self.assertFalse(audit.compare_backups(a,self.write('b.zip',profile=b))['equal'])

    def test_media_changes(self):
        a=self.write('a.zip'); b=self.write('b.zip',blob=b'changed')
        r=audit.compare_backups(a,b);self.assertFalse(r['equal']);self.assertEqual(r['binary_changes'],['media/im1'])

    def test_metadata_changes(self):
        a=self.write('a.zip'); idx=copy.deepcopy(self.index);idx[0]['name']='other.png'
        self.assertFalse(audit.compare_backups(a,self.write('b.zip',index=idx))['equal'])

    def test_numeric_precision(self):
        a=audit.parse_json(b'{"x":0.1000000000000000001}')
        b=audit.parse_json(b'{"x":0.1000000000000000002}')
        self.assertEqual(list(audit.differences(a,b)),['/x'])

    def test_no_write_to_input(self):
        path=self.write();before=path.read_bytes();audit.inspect_backup(path);self.assertEqual(path.read_bytes(),before)


if __name__ == '__main__':
    unittest.main()
