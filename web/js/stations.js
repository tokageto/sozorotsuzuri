// 近くの駅：国土数値情報（鉄道データ）を加工した geo/stations.json を使う
// ・データは端末に保存されるので、電波がなくても使える（位置情報も電波なしで取れる）
// ・JR東日本の時刻表データはアプリに取り込まない（公式サイトの条件）。公式ページを開くリンクにする

export const STATION_CREDIT = '出典：国土数値情報（鉄道データ）（国土交通省）2025年度版を加工して作成（CC BY 4.0）';
export const STATION_CREDIT_URL = 'https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html';

export const JR_EAST = '東日本旅客鉄道';
export const JR_TIMETABLE_TOP = 'https://timetables.jreast.co.jp/';
const JR_TIMETABLE_RE = /^https:\/\/timetables\.jreast\.co\.jp\/[\w./?=&%-]*$/;

const OP_SHORT = {
  '東日本旅客鉄道': 'JR東日本',
  '東海旅客鉄道': 'JR東海',
  '北海道旅客鉄道': 'JR北海道',
  '西日本旅客鉄道': 'JR西日本',
  '東京地下鉄': '東京メトロ',
};
export const opShort = op => OP_SHORT[op] || op;
export const isJr = op => /旅客鉄道$/.test(op);

let cache = null;
let loading = null;

/** 駅データを読み込む（1回だけ） */
export function loadStations() {
  if (cache) return Promise.resolve(cache);
  if (!loading) {
    loading = fetch('geo/stations.json')
      .then(r => { if (!r.ok) throw new Error('駅データを読み込めませんでした'); return r.json(); })
      .then(j => {
        cache = j.s.map(s => ({
          name: s[0], op: j.ops[s[1]], lines: s[2].map(i => j.lines[i]), lat: s[3], lng: s[4], shinkansen: !!s[5],
        }));
        return cache;
      })
      .catch(e => { loading = null; throw e; });
  }
  return loading;
}

/** 2点間の距離（m） */
export function distance(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function fmtDistance(m) {
  if (m < 1000) return Math.round(m / 10) * 10 + 'm';
  return (m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + 'km';
}

/** 近い順に駅を返す */
export function nearest(list, lat, lng, { jrOnly = false, limit = 10 } = {}) {
  return list
    .filter(s => !jrOnly || s.op === JR_EAST)
    .map(s => Object.assign({ dist: distance(lat, lng, s.lat, s.lng) }, s))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, limit);
}

/** 駅名で探す（前方一致を先に、次に部分一致） */
export function searchByName(list, q, { jrOnly = false, limit = 20 } = {}) {
  q = (q || '').trim().replace(/駅$/, '');
  if (!q) return [];
  const pool = list.filter(s => !jrOnly || s.op === JR_EAST);
  const head = pool.filter(s => s.name.startsWith(q));
  const part = pool.filter(s => !s.name.startsWith(q) && s.name.includes(q));
  return head.concat(part).slice(0, limit);
}

/** JR東日本の運行情報ページ（地域はおおよその位置で選ぶ） */
export function jrTrainInfo(s) {
  const base = 'https://traininfo.jreast.co.jp/train_info/';
  if (s.lat >= 37.0) return { url: base + 'tohoku.aspx', label: '運行情報（東北）' };
  if (s.lng < 139.3 && s.lat >= 36.3) return { url: base + 'shinetsu.aspx', label: '運行情報（信越）' };
  return { url: base + 'kanto.aspx', label: '運行情報（関東）' };
}

/**
 * Yahoo!乗換案内で「普通列車だけ」の経路を探すURL
 * 新幹線・有料特急・飛行機・高速バス・路線バス・フェリーを使わない設定にする。
 * firstTrain: true なら「始発」で探す（1日でどこまで行けるかを見る用）。false なら今の時刻から
 * 日付は乗換案内のページで変えられる
 */
export function localTrainUrl(from, to, firstTrain = true) {
  const p = new URLSearchParams({
    from: (from || '').trim(), to: (to || '').trim(), type: firstTrain ? '3' : '1',
    ticket: 'ic', expkind: '1', ws: '3', s: '0',
    al: '0', shin: '0', ex: '0', hb: '0', lb: '0', sr: '0',
  });
  return 'https://transit.yahoo.co.jp/search/result?' + p.toString();
}

export const stationKey = s => s.op + '|' + s.name;
export const isJrTimetableUrl = u => JR_TIMETABLE_RE.test((u || '').trim());
/** 駅のページ（…/timetable/listNNNN.html）か。路線ごとのページ（…/2612/timetable/…）は毎月の更新でURLが変わる */
export const isJrStationPageUrl = u => /^https:\/\/timetables\.jreast\.co\.jp\/timetable\/list\d+\.html$/.test((u || '').trim());
