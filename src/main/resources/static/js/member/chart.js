/* ==============================================================
   누적 선 그래프 (라이브러리 없이 SVG로 그림)

   drawLineChart(상자, {
     labels:      ['1월', '2월', ...],
     mine:        [2, 2, 4, ...],        초록 실선. 값이 없는 달은 null
     team:        [1.1, 1.6, 3, ...],    회색 점선
     mineName:    '나',
     teamName:    '팀',
     max:         22,                    세로축 끝값
     ticks:       [0, 5, 10, 15, 20],    세로축 눈금
     formatTick:  value => `${value}`,
     formatValue: value => `${value}회`
   })

   마우스를 올리거나 손가락을 대면 그 달 값이 뜨고,
   키보드 좌우 화살표로도 볼 수 있습니다. 모양은 dashboard.css의 .chart에 있습니다.
   ============================================================== */

(function () {
  'use strict';

  const PADDING = { top: 8, bottom: 28 };
  const LABEL_GAP = 20; // 오른쪽 이름표 두 개가 겹치지 않게 두는 최소 간격

  const charts = new WeakMap();
  const ruler = document.createElement('canvas').getContext('2d');

  const resizeObserver = new ResizeObserver(entries => {
    entries.forEach(entry => render(entry.target));
  });

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
  }

  function textWidth(text) {
    ruler.font = '700 13px "Noto Sans KR", sans-serif';
    return Math.ceil(ruler.measureText(text).width);
  }

  function drawLineChart(box, options) {
    const isNew = !charts.has(box);
    charts.set(box, { options, selected: null });

    if (isNew) {
      box.innerHTML = '<svg aria-hidden="true"></svg><div class="chart-tip" hidden></div>';
      box.tabIndex = 0;
      box.setAttribute('role', 'img');
      bindEvents(box);
      resizeObserver.observe(box);
      document.fonts.ready.then(() => render(box));
    }

    const values = options.labels.map((label, i) => {
      return `${label} ${options.mine[i] == null ? '기록 없음' : options.formatValue(options.mine[i])}`;
    });
    box.setAttribute('aria-label', `${options.mineName}: ${values.join(', ')}`);
    render(box);
  }


  /* ---------- 그리기 ---------- */

  function render(box) {
    const chart = charts.get(box);
    const width = box.clientWidth;
    const height = box.clientHeight;
    if (!chart || !width) return;

    const { labels, mine, team, mineName, teamName, max, ticks, formatTick, formatValue } = chart.options;
    const last = labels.length - 1;
    const valueText = value => (value == null ? '기록 없음' : formatValue(value));
    const mineLabel = `${mineName} ${valueText(mine[last])}`;
    const teamLabel = `${teamName} ${valueText(team[last])}`;

    // 글자 길이에 맞춰 양옆 여백을 정함
    const left = Math.max(...ticks.map(tick => textWidth(formatTick(tick)))) + 14;
    const right = width - Math.max(textWidth(mineLabel), textWidth(teamLabel)) - 14;
    const bottom = height - PADDING.bottom;

    const x = index => left + 4 + (index / (last || 1)) * (right - left - 8);
    const y = value => bottom - (value / max) * (bottom - PADDING.top);
    chart.scale = { x, y, bottom, last, left, right };

    const toPath = values => {
      const points = values
        .map((value, i) => (value == null ? null : `${x(i).toFixed(1)} ${y(value).toFixed(1)}`))
        .filter(Boolean);
      return points.length ? `M${points.join('L')}` : '';
    };

    // 두 이름표가 가까우면 위아래로 벌림
    let mineY = y(mine[last] ?? 0);
    let teamY = y(team[last] ?? 0);
    const push = Math.max(0, LABEL_GAP - Math.abs(mineY - teamY)) / 2;
    const direction = mineY <= teamY ? 1 : -1;
    mineY -= push * direction;
    teamY += push * direction;

    const grid = ticks.map(tick => `
      <path class="${tick === 0 ? 'chart-axis' : 'chart-grid'}" d="M${left} ${y(tick)}H${right}"/>
      <text x="0" y="${y(tick) + 4.5}">${formatTick(tick)}</text>`).join('');

    // 좁으면 한 달씩 건너뛰어 적음
    const step = right - left > 360 ? 1 : 2;
    const months = labels.map((label, i) => (i % step ? '' :
      `<text x="${x(i)}" y="${height - 4}" text-anchor="middle">${label}</text>`)).join('');

    box.querySelector('svg').innerHTML = `
      ${grid}
      ${months}
      <path class="chart-line-team" d="${toPath(team)}"/>
      <path class="chart-line-mine" d="${toPath(mine)}"/>
      ${mine[last] == null ? '' : `<circle class="chart-dot" cx="${x(last)}" cy="${y(mine[last])}" r="5"/>`}
      <text class="chart-label-mine" x="${right + 12}" y="${mineY + 4.5}">${escapeHtml(mineLabel)}</text>
      <text x="${right + 12}" y="${teamY + 4.5}">${escapeHtml(teamLabel)}</text>
      <g></g>`;

    select(box, null);
  }


  /* ---------- 한 달을 골랐을 때 ---------- */

  function select(box, index) {
    const chart = charts.get(box);
    const tip = box.querySelector('.chart-tip');
    const cursor = box.querySelector('svg g');
    chart.selected = index;

    if (index == null || !chart.scale) {
      tip.hidden = true;
      if (cursor) cursor.innerHTML = '';
      return;
    }

    const { labels, mine, team, mineName, teamName, formatValue } = chart.options;
    const { x, y, bottom } = chart.scale;
    const px = x(index);
    const value = mine[index];

    cursor.innerHTML = `<path class="chart-cursor" d="M${px} ${PADDING.top}V${bottom}"/>` +
      (value == null ? '' : `<circle class="chart-dot" cx="${px}" cy="${y(value)}" r="5"/>`);

    tip.innerHTML = `
      <strong>${labels[index]}까지</strong><br>
      ${escapeHtml(mineName)} ${value == null ? '기록 없음' : formatValue(value)}<br>
      ${escapeHtml(teamName)} ${team[index] == null ? '기록 없음' : formatValue(team[index])}`;
    tip.hidden = false;

    // 오른쪽 절반에서는 왼쪽으로 띄워 화면 밖으로 안 나가게 함
    const onRight = px > box.clientWidth / 2;
    tip.style.left = onRight ? '' : `${px + 10}px`;
    tip.style.right = onRight ? `${box.clientWidth - px + 10}px` : '';
  }

  function nearestIndex(box, event) {
    const { left, right, last } = charts.get(box).scale;
    const position = event.clientX - box.getBoundingClientRect().left;
    const index = Math.round(((position - left - 4) / (right - left - 8)) * last);
    return Math.min(last, Math.max(0, index));
  }

  function bindEvents(box) {
    const follow = event => select(box, nearestIndex(box, event));
    const clear = () => select(box, null);

    box.addEventListener('pointermove', follow);
    box.addEventListener('pointerdown', follow);
    box.addEventListener('pointerleave', clear);
    box.addEventListener('blur', clear);

    box.addEventListener('keydown', event => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!move) return;
      event.preventDefault();
      const { selected, scale } = charts.get(box);
      const next = selected == null ? scale.last : selected + move;
      select(box, Math.min(scale.last, Math.max(0, next)));
    });
  }

  window.drawLineChart = drawLineChart;
})();
