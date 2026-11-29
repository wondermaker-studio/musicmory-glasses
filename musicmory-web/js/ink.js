/* Musicmory ink: 악보 위 메모 — 펜(손글씨), 형광펜, 글자, 지우개.
 * 메모는 가까운 음표에 붙여서 저장한다. 그래서 조옮김·크기 변경·화면 폭이 바뀌어도 제자리를 따라간다.
 * mark = { id, type:'pen'|'hi'|'text', color, mi, off, pts:[[dx,dy],…] (pen/hi), x, y, text (text) }
 *        dx,dy,x,y는 붙은 음표 위치 기준, 악보 크기 1배 기준 픽셀. */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});
  const NS = 'http://www.w3.org/2000/svg';

  class Ink {
    constructor(svg, paper) {
      this.svg = svg;
      this.paper = paper;
      this.marks = [];
      this.tool = null;      // 'pen' | 'hi' | 'text' | 'erase' | null
      this.color = '#D92D20';
      this.zoom = 1;
      this.anchors = [];     // [{ mi, off, x, y }] 지금 화면의 음표 위치
      this.onChange = null;
      this.onText = null;    // (x, y, done(text)) 글자 입력창을 띄워 달라는 요청
      this.history = [];     // 되돌리기용 이전 상태들
      this._drawing = null;
      svg.addEventListener('pointerdown', (e) => this._down(e));
      svg.addEventListener('pointermove', (e) => this._move(e));
      svg.addEventListener('pointerup', (e) => this._up(e));
      svg.addEventListener('pointercancel', (e) => this._up(e));
    }
    // 바꾸기 전 상태를 쌓아 둔다 (최대 60개)
    _save() {
      this.history.push(this.marks.map((m) => Object.assign({}, m, m.pts ? { pts: m.pts.slice() } : {})));
      if (this.history.length > 60) this.history.shift();
    }
    undo() {
      if (!this.history.length) return false;
      this.marks = this.history.pop();
      this.render();
      if (this.onChange) this.onChange();
      return true;
    }
    reset(marks) {
      this.marks = marks;
      this.history = [];
    }
    setTool(tool) {
      this.tool = tool;
      this.svg.style.pointerEvents = tool ? 'auto' : 'none';
      this.svg.style.touchAction = tool ? 'none' : 'auto';
      this.svg.style.cursor = tool === 'erase' ? 'cell' : tool === 'text' ? 'text' : tool ? 'crosshair' : 'default';
    }
    // 악보를 다시 그린 뒤: 음표 위치와 크기를 알려 주면 메모를 제자리에 다시 그린다.
    layout(anchors, zoom) {
      this.anchors = anchors;
      this.zoom = zoom;
      this.render();
    }
    _base(mark) {
      let best = null, bestD = Infinity;
      for (const a of this.anchors) {
        if (a.mi !== mark.mi) continue;
        const d = Math.abs(a.off - mark.off);
        if (d < bestD) { bestD = d; best = a; }
      }
      return best || this.anchors[0] || { x: 0, y: 0 };
    }
    _nearest(x, y) {
      let best = null, bestD = Infinity;
      for (const a of this.anchors) {
        const d = (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y) * 4; // 같은 줄의 음표를 먼저 고른다
        if (d < bestD) { bestD = d; best = a; }
      }
      return best || { mi: 0, off: 0, x: 0, y: 0 };
    }
    _point(e) {
      const r = this.paper.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    }
    points(mark) {
      const b = this._base(mark), z = this.zoom;
      return mark.pts.map(([dx, dy]) => [b.x + dx * z, b.y + dy * z]);
    }
    render() {
      const svg = this.svg;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      this.marks.forEach((m) => {
        let el;
        if (m.type === 'text') {
          const b = this._base(m);
          el = document.createElementNS(NS, 'text');
          el.setAttribute('x', b.x + m.x * this.zoom);
          el.setAttribute('y', b.y + m.y * this.zoom);
          el.setAttribute('fill', m.color);
          el.setAttribute('font-size', 16 * this.zoom);
          el.setAttribute('font-weight', '600');
          el.textContent = m.text;
        } else {
          el = document.createElementNS(NS, 'polyline');
          el.setAttribute('points', this.points(m).map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '));
          el.setAttribute('fill', 'none');
          el.setAttribute('stroke', m.color);
          el.setAttribute('stroke-linejoin', 'round');
          el.setAttribute('stroke-linecap', m.type === 'hi' ? 'butt' : 'round');
          el.setAttribute('stroke-width', (m.type === 'hi' ? 14 : 2.4) * this.zoom);
          if (m.type === 'hi') el.setAttribute('stroke-opacity', '0.35');
        }
        el.dataset.id = m.id;
        svg.appendChild(el);
      });
    }
    _down(e) {
      if (!this.tool) return;
      e.preventDefault();
      const [x, y] = this._point(e);
      if (this.tool === 'erase') { this._save(); this._drawing = { erase: true, before: this.marks.length }; this._erase(x, y); return; }
      const a = this._nearest(x, y);
      if (this.tool === 'text') {
        if (this.onText) this.onText(x, y, (text) => {
          if (!text || !text.trim()) return;
          this._save();
          this.marks.push({ id: 'm' + Date.now().toString(36), type: 'text', color: this.color, mi: a.mi, off: a.off, x: (x - a.x) / this.zoom, y: (y - a.y) / this.zoom, text: text.trim().slice(0, 120) });
          this.render();
          if (this.onChange) this.onChange();
        });
        return;
      }
      try { this.svg.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      this._save();
      const mark = { id: 'm' + Date.now().toString(36), type: this.tool, color: this.color, mi: a.mi, off: a.off, pts: [[(x - a.x) / this.zoom, (y - a.y) / this.zoom]] };
      this.marks.push(mark);
      this._drawing = { mark, a, last: [x, y] };
      this.render();
    }
    _move(e) {
      const d = this._drawing;
      if (!d) return;
      const [x, y] = this._point(e);
      if (d.erase) { this._erase(x, y); return; }
      if (Math.abs(x - d.last[0]) + Math.abs(y - d.last[1]) < 2.5) return;
      d.last = [x, y];
      d.mark.pts.push([Math.round(((x - d.a.x) / this.zoom) * 10) / 10, Math.round(((y - d.a.y) / this.zoom) * 10) / 10]);
      const el = this.svg.lastChild;
      if (el) el.setAttribute('points', this.points(d.mark).map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '));
    }
    _up() {
      const d = this._drawing;
      this._drawing = null;
      if (!d) return;
      if (d.erase) { if (this.marks.length === d.before) this.history.pop(); else if (this.onChange) this.onChange(); return; } // 아무것도 안 지웠으면 기록하지 않는다
      if (d.mark && d.mark.pts.length < 2) d.mark.pts.push([d.mark.pts[0][0] + 0.5, d.mark.pts[0][1]]); // 점 하나도 보이게
      if (this.onChange) this.onChange();
    }
    _erase(x, y) {
      const before = this.marks.length;
      this.marks = this.marks.filter((m) => {
        if (m.type === 'text') {
          const b = this._base(m), tx = b.x + m.x * this.zoom, ty = b.y + m.y * this.zoom;
          return !(x > tx - 6 && x < tx + m.text.length * 10 * this.zoom + 6 && y > ty - 20 * this.zoom && y < ty + 6);
        }
        const reach = m.type === 'hi' ? 10 * this.zoom : 8;
        return !this.points(m).some((p) => Math.abs(p[0] - x) < reach && Math.abs(p[1] - y) < reach);
      });
      if (this.marks.length !== before) this.render();
    }
    // 내보내기용: 캔버스에 메모를 그린다. (ox, oy)는 종이 좌표를 캔버스 좌표로 옮기는 값, k는 배율.
    paint(g, ox, oy, k) {
      this.marks.forEach((m) => {
        g.save();
        if (m.type === 'text') {
          const b = this._base(m);
          g.fillStyle = m.color;
          g.font = '600 ' + 16 * this.zoom * k + 'px sans-serif';
          g.fillText(m.text, (b.x + m.x * this.zoom - ox) * k, (b.y + m.y * this.zoom - oy) * k);
        } else {
          g.strokeStyle = m.color;
          g.globalAlpha = m.type === 'hi' ? 0.35 : 1;
          g.lineWidth = (m.type === 'hi' ? 14 : 2.4) * this.zoom * k;
          g.lineJoin = 'round';
          g.lineCap = m.type === 'hi' ? 'butt' : 'round';
          g.beginPath();
          this.points(m).forEach((p, i) => (i ? g.lineTo((p[0] - ox) * k, (p[1] - oy) * k) : g.moveTo((p[0] - ox) * k, (p[1] - oy) * k)));
          g.stroke();
        }
        g.restore();
      });
    }
  }

  SA.Ink = Ink;
})();
