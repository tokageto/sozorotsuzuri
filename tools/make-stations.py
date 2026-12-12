"""国土数値情報（鉄道データ N02）から、アプリ用の軽い駅データを作る。

使い方（リポジトリの一番上で）:
    python tools/make-stations.py <N02-25_GML.zip のパス>

出力: web/geo/stations.json
- 対象は関東・東北とその周辺（下の BBOX）
- 同じ駅グループで同じ会社の駅は1つにまとめ、路線名を並べる
- 位置は駅の線の中点（小数5桁）

出典: 国土数値情報（鉄道データ）（国土交通省）2025年度版（CC BY 4.0）を加工して作成
https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html
"""
import json
import sys
import zipfile
from collections import OrderedDict
from pathlib import Path

SRC_IN_ZIP = 'N02-25_GML/UTF-8/N02-25_Station.geojson'
# 南西端〜北東端（緯度, 経度）。関東・東北の13都県が収まる範囲
BBOX = (34.85, 138.30, 41.60, 142.20)
OUT = Path(__file__).resolve().parent.parent / 'web' / 'geo' / 'stations.json'
KIND = {'1': '新幹線', '2': 'JR在来線', '3': '公営', '4': '民営', '5': '第三セクター'}


def midpoint(coords):
    xs = [c[0] for c in coords]
    ys = [c[1] for c in coords]
    return sum(ys) / len(ys), sum(xs) / len(xs)


def main(zip_path):
    data = json.loads(zipfile.ZipFile(zip_path).read(SRC_IN_ZIP))
    ops, lines = [], []
    op_ix, line_ix = {}, {}
    groups = OrderedDict()
    for f in data['features']:
        p = f['properties']
        lat, lng = midpoint(f['geometry']['coordinates'])
        if not (BBOX[0] <= lat <= BBOX[2] and BBOX[1] <= lng <= BBOX[3]):
            continue
        op, line, name = p['N02_004'], p['N02_003'], p['N02_005']
        if op not in op_ix:
            op_ix[op] = len(ops)
            ops.append(op)
        if line not in line_ix:
            line_ix[line] = len(lines)
            lines.append(line)
        key = (p.get('N02_005g') or p['N02_005c'], op, name)
        g = groups.setdefault(key, {'name': name, 'op': op_ix[op], 'lines': [], 'pts': [], 'shinkansen': False})
        if line_ix[line] not in g['lines']:
            g['lines'].append(line_ix[line])
        g['pts'].append((lat, lng))
        if p['N02_002'] == '1':
            g['shinkansen'] = True
    stations = []
    for g in groups.values():
        lat = sum(x[0] for x in g['pts']) / len(g['pts'])
        lng = sum(x[1] for x in g['pts']) / len(g['pts'])
        stations.append([g['name'], g['op'], g['lines'], round(lat, 5), round(lng, 5), 1 if g['shinkansen'] else 0])
    out = {
        'source': '国土数値情報（鉄道データ）（国土交通省）2025年度版を加工して作成',
        'license': 'CC BY 4.0',
        'url': 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html',
        'asOf': '2025-12-31',
        'fields': ['name', 'op', 'lines', 'lat', 'lng', 'shinkansen'],
        'ops': ops,
        'lines': lines,
        's': stations,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('stations', len(stations), 'ops', len(ops), 'lines', len(lines), 'bytes', OUT.stat().st_size)


if __name__ == '__main__':
    main(sys.argv[1])
