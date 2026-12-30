"""Reader for the CC0 MakeHuman-derived character data (ara3d-data npm package)."""
import gzip, json, struct
import numpy as np

T = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Int32Array': '<i4', 'Int8Array': 'i1'}

def load(path):
    b = gzip.decompress(open(path, 'rb').read())
    assert b[:4] == b'MHP1'
    n = struct.unpack('<I', b[4:8])[0]
    head = json.loads(b[8:8 + n])
    base = 8 + n
    out = {}
    for a in head['arrays']:
        out[a['name']] = np.frombuffer(b, dtype=T[a['type']], count=a['length'], offset=base + a['offset']).copy()
    return head['meta'], out
