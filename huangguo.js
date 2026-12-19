// 黄果短剧 TVBox JS 源（自建）
// 依赖：投影仪需开 VPN（源站在境外 CloudFront）

var HOSTS = [
  'https://d2prlw64zv3q3a.cloudfront.net',
  'https://d2f1636icqru0f.cloudfront.net',
  'https://8e78d.qgfhbtzekrm.cc',
  'https://c9ee.kovhqpvfbfi.cc',
  'https://huangguoai.com'
];
var cur = HOSTS[0];
var UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }

function pick(r) {
  if (r === null || r === undefined) return '';
  if (typeof r === 'string') return r;
  if (typeof r === 'object') {
    if (typeof r.content === 'string') return r.content;
    if (typeof r.data === 'string') return r.data;
    if (typeof r.body === 'string') return r.body;
  }
  return String(r);
}

async function getText(url, headers) {
  var h = { 'User-Agent': UA, 'Accept': 'application/json,text/plain,*/*', 'Referer': cur + '/' };
  if (headers) { for (var k in headers) h[k] = headers[k]; }
  var r = await req(url, { headers: h });
  return pick(r);
}

async function postText(url, body, headers) {
  var h = { 'User-Agent': UA, 'Accept': 'application/json', 'Content-Type': 'application/json', 'Referer': cur + '/' };
  if (headers) { for (var k in headers) h[k] = headers[k]; }
  var r = null;
  try { r = await req(url, { method: 'POST', body: body, headers: h }); } catch (e) { r = null; }
  var t = pick(r);
  if (t && t.charAt(0) !== '<') return t;
  if (typeof post === 'function') {
    try { r = await post(url, { body: body, headers: h }); t = pick(r); if (t && t.charAt(0) !== '<') return t; } catch (e) {}
  }
  if (typeof request === 'function') {
    try { r = await request(url, { method: 'POST', body: body, headers: h }); t = pick(r); if (t && t.charAt(0) !== '<') return t; } catch (e) {}
  }
  throw new Error('POST 失败');
}

async function apiData(path) {
  var order = [cur];
  for (var i = 0; i < HOSTS.length; i++) { if (HOSTS[i] !== cur) order.push(HOSTS[i]); }
  var lastMsg = '';
  for (var n = 0; n < order.length; n++) {
    var base = order[n];
    try {
      var txt = await getText(base + path);
      if (!txt || txt.charAt(0) === '<') { lastMsg = 'HTTP 非 JSON'; continue; }
      var j = JSON.parse(txt);
      if (j && Number(j.status) === 1) { cur = base; return j.data === undefined ? {} : j.data; }
      if (j && Number(j.status) === 0 && /不存在/.test(str(j.msg))) { cur = base; return { items: [], pagination: {} }; }
      lastMsg = str(j && j.msg) || 'status!=1';
    } catch (e) { lastMsg = (e && e.message) ? e.message : String(e); }
  }
  throw new Error('黄果接口不可用：' + lastMsg);
}

function fullPic(u) {
  var s = str(u);
  if (!s) return '';
  if (s.indexOf('//') === 0) return 'https:' + s;
  if (s.charAt(0) === '/') return cur + s;
  return s;
}

function vodItem(it) {
  var eps = Number(it.episode_count || it.total_episodes || 0);
  var tag = (it.tags && it.tags.length) ? it.tags.join(' / ') : '';
  var remark = eps ? ('全' + eps + '集') : '';
  if (it.is_finished) remark = remark ? (remark + '·完结') : '已完结';
  return {
    vod_id: str(it.id),
    vod_name: str(it.title),
    vod_pic: fullPic(it.cover),
    vod_remarks: remark,
    vod_year: it.created_at ? str(it.created_at).substring(0, 4) : '',
    type_name: tag,
    vod_content: str(it.description),
    vod_score: str(it.score)
  };
}

function listOut(data) {
  var items = (data && data.items) ? data.items : [];
  var pg = (data && data.pagination) ? data.pagination : {};
  var list = [];
  for (var i = 0; i < items.length; i++) { list.push(vodItem(items[i])); }
  return output({
    page: Number(pg.page) || 1,
    pagecount: Number(pg.pages) || 1,
    limit: Number(pg.size) || 20,
    total: Number(pg.total) || list.length,
    list: list
  });
}

async function home(filter) {
  var classes = [
    { type_id: 'hot', type_name: '🔥热门榜' },
    { type_id: 'new', type_name: '🆕最新上架' }
  ];
  try {
    var d = await apiData('/api/site/categories/video');
    var items = (d && d.items) ? d.items : [];
    for (var i = 0; i < items.length; i++) {
      var c = items[i];
      if (c && c.route) classes.push({ type_id: 'c_' + str(c.route), type_name: str(c.name) });
    }
  } catch (e) {}
  return output({ class: classes, filters: {} });
}

async function homeVod() {
  var d = await apiData('/api/videos?page=1&size=20&sort=hot');
  var items = (d && d.items) ? d.items : [];
  var list = [];
  for (var i = 0; i < items.length; i++) { list.push(vodItem(items[i])); }
  return output({ list: list });
}

async function category(tid, pg, filter, extend) {
  var page = parseInt(pg, 10) || 1;
  var t = str(tid);
  var path;
  if (t === 'new') path = '/api/videos?page=' + page + '&size=20&sort=new';
  else if (t === 'hot' || t === '') path = '/api/videos?page=' + page + '&size=20&sort=hot';
  else if (t.indexOf('c_') === 0) path = '/api/videos/category/' + t.substring(2) + '?page=' + page;
  else path = '/api/videos/category/' + t + '?page=' + page;
  var d = await apiData(path);
  return listOut(d);
}

async function detail(ids) {
  var raw = str(Array.isArray(ids) ? ids[0] : ids);
  var vid = raw.split('_')[0];
  var d = await apiData('/api/videos/' + vid);
  var eps = (d && d.episodes) ? d.episodes : [];
  var plays = [];
  for (var i = 0; i < eps.length; i++) {
    var ep = eps[i];
    var num = Number(ep.ep_num) || (i + 1);
    var t = str(ep.title);
    if (!t || t.indexOf('第') !== 0) t = '第' + num + '集';
    plays.push(t + '$' + vid + '_' + num);
  }
  var vod = vodItem(d || {});
  vod.vod_id = vid;
  vod.vod_play_from = '黄果短剧';
  vod.vod_play_url = plays.join('#');
  if (!vod.vod_content && d && d.description) vod.vod_content = str(d.description);
  if (d && d.counts) vod.vod_content = (vod.vod_content || '') + '\n🔥热度 ' + str(d.counts.hot) + '   ❤️ ' + str(d.counts.like) + '   ⭐ ' + str(d.counts.collect);
  if (!eps.length) { vod.vod_play_url = ''; }
  return output({ list: [vod] });
}

async function search(key, quick, pg) {
  var page = parseInt(pg, 10) || 1;
  var wd = str(key);
  if (!wd) return output({ page: page, pagecount: 1, limit: 20, total: 0, list: [] });
  var d = await apiData('/api/search?q=' + encodeURIComponent(wd) + '&page=' + page);
  return listOut(d);
}

async function play(flag, id, vipFlags) {
  var s = str(id);
  var m = /^(\d+)_(\d+)$/.exec(s);
  var vid = '', ep = '';
  if (m) { vid = m[1]; ep = m[2]; }
  else {
    var nums = s.match(/\d+/g) || [];
    if (nums.length >= 2) { vid = nums[nums.length - 2]; ep = nums[nums.length - 1]; }
  }
  if (!vid || !ep) throw new Error('播放参数无效');
  var order = [cur];
  for (var i = 0; i < HOSTS.length; i++) { if (HOSTS[i] !== cur) order.push(HOSTS[i]); }
  var lastMsg = '';
  for (var n = 0; n < order.length; n++) {
    var base = order[n];
    try {
      var txt = await postText(base + '/api/videos/' + vid + '/episodes/' + ep + '/playback', '{}', { 'Origin': base });
      if (!txt || txt.charAt(0) === '<') { lastMsg = 'HTTP 非 JSON'; continue; }
      var j = JSON.parse(txt);
      var d = (j && j.data) ? j.data : null;
      var st = d && d.streams ? d.streams : null;
      var url = st ? (str(st.main) || str(st.hevc) || str(st.hd) || str(st.sd)) : '';
      if (url) {
        cur = base;
        var hd = { 'User-Agent': UA, 'Referer': base + '/' };
        if (d.cdn && d.cdn.authValue) { hd[str(d.cdn.authKey) || 'x-cdn-auth'] = str(d.cdn.authValue); }
        return output({ parse: 0, url: url, header: hd });
      }
      lastMsg = str(j && j.msg) || '无播放地址';
    } catch (e) { lastMsg = (e && e.message) ? e.message : String(e); }
  }
  throw new Error('取播放地址失败：' + lastMsg);
}

function init(cfg) {}
function live(liveFlag) { return ''; }
function proxy(params) { return [200, 'text/plain', '']; }
async function action(action, value) { return output({}); }
function sniffer() {}
function isVideo(url) { return /\.(m3u8|mp4|flv|mkv)(\?|$)/i.test(str(url)); }
function destroy() {}

function homeContent(filter) { return home(filter); }
function homeVideoContent() { return homeVod(); }
function categoryContent(tid, pg, filter, extend) { return category(tid, pg, filter, extend); }
function detailContent(ids) { return detail(ids); }
function searchContent(key, quick, pg) { return search(key, quick, pg); }
function playerContent(flag, id, vipFlags) { return play(flag, id, vipFlags); }

export default {
  init: init, home: home, homeVod: homeVod, category: category, detail: detail,
  search: search, play: play, live: live, proxy: proxy, action: action,
  sniffer: sniffer, isVideo: isVideo, destroy: destroy,
  homeContent: homeContent, homeVideoContent: homeVideoContent,
  categoryContent: categoryContent, detailContent: detailContent,
  searchContent: searchContent, playerContent: playerContent
};
