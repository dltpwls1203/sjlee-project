/* ==============================================================
   대시보드 페이지

   처음에는 로그인한 사람 기록을 보여주고,
   검색이나 순위에서 팀원을 고르면 그 사람 기록으로 바꿉니다.
   연도는 올해가 기본이고, 팀원을 바꿔도 고른 연도를 유지합니다.
   ============================================================== */

(function () {
  'use strict';

  const RESULT = {
    WIN: { text: '승', style: 'match-win' },
    DRAW: { text: '무', style: 'match-draw' },
    LOSE: { text: '패', style: 'match-lose' }
  };

  const POSITION = { FW: '공격수', MF: '미드필더', DF: '수비수', GK: '골키퍼' };

  const RANK_PREVIEW = 5; // 순위를 접었을 때 보여줄 줄 수
  const RANK_MIN_MATCHES = 5; // 서버(MemberDashboardService)의 RANKING_MIN_MATCHES와 같은 값

  let me = null;            // 로그인한 사람
  let members = [];         // 팀원 전체 (검색용)
  let dashboard = null;     // 지금 보고 있는 사람의 데이터
  let showAllRanks = false;
  let lastRequest = 0;      // 팀원을 빠르게 바꿀 때 늦게 온 응답을 버리려고 셈


  /* ---------- 도우미 ---------- */

  const byId = id => document.getElementById(id);

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
  }

  function positionName(position) {
    return POSITION[position] || position || '';
  }

  // '2026-12-05' -> { month: 12, day: 5 }
  function parseDate(date) {
    const [, month, day] = date.split('-').map(Number);
    return { month, day };
  }

  function shortDate(date) {
    const { month, day } = parseDate(date);
    return `${month}/${day}`;
  }

  function longDate(date) {
    const { month, day } = parseDate(date);
    return `${month}월 ${day}일`;
  }

  // '팀 평균보다 5%p 높아요'
  function compareText(target, difference, formatDifference, more, less) {
    if (Math.abs(difference) < 0.05) return `${target}과 같아요`;
    return `${target}보다 ${formatDifference(Math.abs(difference))} ${difference > 0 ? more : less}`;
  }


  /* ---------- 불러오기 ---------- */

  async function init() {
    bindEvents();
    me = await api.getMe();

    if (me.position) byId('accountPosition').textContent = positionName(me.position);

    if (me.id == null) {
      showNoPlayer();
      return;
    }

    members = await api.getMembers();
    byId('teamSize').textContent = `팀원 ${members.length}명`;
    await showMember(me.id);
  }

  async function showMember(memberId, season = dashboard?.season) {
    const request = ++lastRequest;
    try {
      // 연도가 바뀌면 검색 목록의 출석률도 그 연도로 다시 불러옴
      const seasonChanged = dashboard && season !== dashboard.season;
      const [data, seasonMembers] = await Promise.all([
        api.getDashboard(memberId, season),
        seasonChanged ? api.getMembers(season) : members
      ]);
      if (request !== lastRequest) return;
      members = seasonMembers;
      dashboard = data;
      showAllRanks = false;
      render();
    } catch (error) {
      if (request !== lastRequest) return;
      if (dashboard) byId('seasonSelect').value = dashboard.season;
      showLoadError(error);
    }
  }

  // 회원에 연결된 선수가 없으면 안내만 보여줌
  function showNoPlayer() {
    byId('pageTitle').textContent = '내 대시보드';
    byId('noPlayer').hidden = false;
    byId('summary').hidden = true;
    document.querySelector('.search').hidden = true;
    document.querySelectorAll('.content > .row').forEach(row => { row.hidden = true; });
  }

  function showLoadError(error) {
    if (error.status === 401) {
      location.replace('/members/login');
      return;
    }
    console.error(error);
    byId('pageSub').textContent = '기록을 불러오지 못했어요. 새로고침해 주세요.';
  }

  // 다른 사람으로 바꾼 뒤에는 맨 위로
  async function switchMember(memberId) {
    await showMember(memberId);
    window.scrollTo({ top: 0 });
  }


  /* ---------- 그리기 ---------- */

  function render() {
    renderHead();
    renderSummary();
    renderCharts();
    renderRecords();
    renderRecentMatches();
    renderAttendance();
    renderRanking();
  }

  function isMine() {
    return dashboard.member.id === me.id;
  }

  function renderHead() {
    const { member, season, seasons } = dashboard;
    const info = [isMine() ? member.name : '', positionName(member.position), `${season} 시즌`];

    byId('pageTitle').textContent = isMine() ? '내 대시보드' : `${member.name}님의 기록`;
    byId('pageSub').textContent = info.filter(Boolean).join(' · ');
    byId('backButton').hidden = isMine();

    byId('seasonSelect').innerHTML = seasons.map(year => `<option value="${year}">${year}년</option>`).join('');
    byId('seasonSelect').value = season;
    byId('seasonSelect').hidden = false;
  }

  function renderSummary() {
    const s = dashboard.summary;
    const items = [
      { label: '시즌 출석률', value: `${s.attendanceRate}%`, note: `팀 평균 ${s.teamAttendanceRate}%` },
      { label: '출석 횟수', value: `${s.attendanceCount}회`, note: `${s.totalCount}회 중` },
      { label: '매치 승률', value: `${s.winRate}%`, note: `${s.win}승 ${s.draw}무 ${s.lose}패` },
      { label: '연속 출석', value: `${s.streak}회`, note: `최장 ${s.bestStreak}회` }
    ];

    byId('summary').innerHTML = items.map(item => `
      <div class="summary-item">
        <dt class="summary-label">${item.label}</dt>
        <dd class="summary-value">${item.value}</dd>
        <dd class="summary-note">${item.note}</dd>
      </div>`).join('');
  }

  function renderCharts() {
    const { attendanceTrend, winRateTrend, summary, member } = dashboard;
    const mineName = isMine() ? '나' : member.name;
    const attendanceEnd = attendanceTrend[attendanceTrend.length - 1];
    const winRateEnd = winRateTrend[winRateTrend.length - 1];

    byId('attendanceTrendDesc').textContent = attendanceEnd.mine == null ? '가입 후 열린 경기가 없어요' : compareText(
      '팀 평균', summary.attendanceRate - summary.teamAttendanceRate, value => `${value}%p`, '높아요', '낮아요');
    byId('winRateTrendDesc').textContent = winRateEnd.mine == null ? '아직 뛴 매치가 없어요' : compareText(
      '팀 승률', summary.winRate - winRateEnd.team, value => `${value}%p`, '높아요', '낮아요');

    drawLineChart(byId('attendanceChart'), {
      labels: attendanceTrend.map(item => `${item.month}월`),
      mine: attendanceTrend.map(item => item.mine),
      team: attendanceTrend.map(item => item.team),
      mineName,
      teamName: '팀',
      max: 100,
      ticks: [0, 25, 50, 75, 100],
      formatTick: value => `${value}%`,
      formatValue: value => `${value}%`
    });

    drawLineChart(byId('winRateChart'), {
      labels: winRateTrend.map(item => `${item.month}월`),
      mine: winRateTrend.map(item => item.mine),
      team: winRateTrend.map(item => item.team),
      mineName,
      teamName: '팀',
      max: 100,
      ticks: [0, 25, 50, 75, 100],
      formatTick: value => `${value}%`,
      formatValue: value => `${value}%`
    });
  }

  function renderRecords() {
    const { records, teamRecord } = dashboard;
    const rows = teamRecord ? [...records, { ...teamRecord, isTeam: true }] : records;

    byId('recordList').innerHTML = rows.map(record => {
      const parts = [
        ['record-win', record.win],
        ['record-draw', record.draw],
        ['record-lose', record.lose]
      ].filter(([, count]) => count > 0);
      const label = record.recent
        ? `최근 ${record.recent}경기`
        : `${record.isTeam ? '팀 ' : ''}전체 ${record.win + record.draw + record.lose}경기`;

      return `
        <li>
          <p class="record-line">
            <span class="record-label">${label}</span>
            <span class="record-detail">${record.win}승 ${record.draw}무 ${record.lose}패</span>
            <span class="record-rate">${record.rate}%</span>
          </p>
          <div class="record-bar" aria-hidden="true">
            ${parts.map(([style, count]) => `<span class="${style}" style="flex: ${count}"></span>`).join('')}
          </div>
        </li>`;
    }).join('');
  }

  function renderRecentMatches() {
    const matches = dashboard.recentMatches;

    byId('recentTitle').textContent = matches.length ? `최근 ${matches.length}경기` : '최근 경기';
    byId('matchList').innerHTML = matches.map(match => `
      <li class="match-item">
        <span class="match-badge ${RESULT[match.result].style}">${RESULT[match.result].text}</span>
        <span class="match-score">${escapeHtml(match.score)}</span>
        <span class="match-date">${shortDate(match.date)}</span>
      </li>`).join('');
  }

  function renderAttendance() {
    const days = dashboard.attendance;
    const attendedCount = days.filter(day => day.attended).length;

    byId('attendedCount').textContent = attendedCount;
    byId('absentCount').textContent = days.length - attendedCount;
    byId('dayList').innerHTML = days.map(day => {
      const status = day.attended ? '출석' : '불참';
      const type = day.type === 'MATCH' ? '매치' : '자체게임';
      return `
        <li class="day ${day.attended ? 'day-attended' : 'day-absent'}" title="${longDate(day.date)} ${type} ${status}">
          ${shortDate(day.date)}<span class="sr-only">${status}</span>
        </li>`;
    }).join('');
  }

  function renderRanking() {
    const { ranking, member, summary } = dashboard;
    const current = ranking.find(item => item.id === member.id);

    // 접었을 때 5등 밖이면 마지막 줄에 보고 있는 사람을 넣음
    let rows = ranking;
    if (!showAllRanks) {
      rows = ranking.slice(0, RANK_PREVIEW);
      if (current && !rows.includes(current)) rows = [...ranking.slice(0, RANK_PREVIEW - 1), current];
    }

    byId('rankList').innerHTML = rows.map(item => `
      <li>
        <button class="rank-item" type="button" data-member-id="${item.id}" ${item === current ? 'aria-current="true"' : ''}>
          <span class="rank-number">${item.rank}</span>
          <span class="rank-name">${escapeHtml(item.name)}${item.id === me.id ? ' (나)' : ''}</span>
          <span>${item.attendanceRate}%</span>
        </button>
      </li>`).join('');

    // 가입한 지 얼마 안 돼 순위에 없으면 이유를 알려줌
    byId('rankNote').hidden = Boolean(current) || summary.totalCount >= RANK_MIN_MATCHES;
    byId('rankNote').textContent = `가입 후 ${RANK_MIN_MATCHES}경기부터 순위에 들어가요. ${isMine() ? '나는' : `${member.name}님은`} 지금 ${summary.totalCount}경기예요.`;

    byId('rankToggle').hidden = ranking.length <= RANK_PREVIEW;
    byId('rankToggle').textContent = showAllRanks ? '접기' : '전체 보기';
    byId('rankToggle').setAttribute('aria-expanded', showAllRanks);
  }

  /* ---------- 팀원 검색: 이름 일부나 초성(ㅇㅅㅈ)으로 찾기 ---------- */

  const INITIALS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
  const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
  const FINALS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];

  const searchInput = byId('searchInput');
  const searchList = byId('searchList');
  let found = [];       // 검색된 팀원
  let activeIndex = 0;  // 화살표로 고른 줄

  // 글자를 자음과 모음으로 풉니다. '김' -> 'ㄱㅣㅁ', initialsOnly면 'ㄱ'
  function splitHangul(text, initialsOnly) {
    return [...text.replace(/\s/g, '')].map(char => {
      const code = char.charCodeAt(0) - 0xac00;
      if (code < 0 || code > 11171) return char;
      const initial = INITIALS[Math.floor(code / 588)];
      if (initialsOnly) return initial;
      return initial + VOWELS[Math.floor((code % 588) / 28)] + FINALS[code % 28];
    }).join('');
  }

  function searchMembers(keyword) {
    const initialsOnly = /^[ㄱ-ㅎ\s]+$/.test(keyword);
    const target = splitHangul(keyword, initialsOnly);
    const startsWith = member => splitHangul(member.name, initialsOnly).startsWith(target);

    return members
      .filter(member => splitHangul(member.name, initialsOnly).includes(target))
      .sort((a, b) => startsWith(b) - startsWith(a)); // 앞 글자가 맞는 사람 먼저
  }

  function openSearch() {
    found = searchMembers(searchInput.value);
    activeIndex = Math.max(0, Math.min(activeIndex, found.length - 1));

    searchList.innerHTML = found.length ? found.map((member, i) => `
      <li class="search-item" role="option" id="searchItem${i}" data-index="${i}" aria-selected="${i === activeIndex}">
        <span class="avatar" aria-hidden="true">${escapeHtml(member.name[0])}</span>
        <div>
          <p class="search-name">${escapeHtml(member.name)}${member.id === me.id ? ' (나)' : ''}</p>
          <p class="search-info">${member.position ? `${escapeHtml(positionName(member.position))} · ` : ''}출석 ${member.attendanceRate}%</p>
        </div>
      </li>`).join('') : '<li class="search-empty">그 이름의 팀원이 없어요.</li>';

    searchList.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');

    const activeItem = byId(`searchItem${activeIndex}`);
    if (activeItem) {
      searchInput.setAttribute('aria-activedescendant', activeItem.id);
      keepInView(activeItem);
    } else {
      searchInput.removeAttribute('aria-activedescendant');
    }
  }

  // 고른 줄이 목록 밖으로 나가면 목록만 스크롤
  function keepInView(item) {
    const itemBottom = item.offsetTop + item.offsetHeight;
    if (item.offsetTop < searchList.scrollTop) {
      searchList.scrollTop = item.offsetTop - 6;
    } else if (itemBottom > searchList.scrollTop + searchList.clientHeight) {
      searchList.scrollTop = itemBottom - searchList.clientHeight + 6;
    }
  }

  function closeSearch() {
    searchList.hidden = true;
    searchInput.value = '';
    searchInput.setAttribute('aria-expanded', 'false');
    searchInput.removeAttribute('aria-activedescendant');
  }

  function chooseMember(index) {
    const member = found[index];
    if (!member) return;
    searchInput.blur(); // blur가 목록을 닫음
    switchMember(member.id);
  }

  function restartSearch() {
    activeIndex = 0;
    openSearch();
  }

  function handleSearchKey(event) {
    if (event.isComposing) return; // 한글을 조합하는 중에 누른 키는 무시

    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move && found.length) {
      event.preventDefault();
      activeIndex = (activeIndex + move + found.length) % found.length;
      openSearch();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      chooseMember(activeIndex);
    } else if (event.key === 'Escape') {
      searchInput.blur();
    }
  }


  /* ---------- 누르기 ---------- */

  function bindEvents() {
    searchInput.addEventListener('focus', restartSearch);
    searchInput.addEventListener('input', restartSearch);
    searchInput.addEventListener('blur', closeSearch);
    searchInput.addEventListener('keydown', handleSearchKey);

    // 목록을 눌러도 입력칸 포커스가 풀리지 않게 함
    searchList.addEventListener('pointerdown', event => event.preventDefault());
    searchList.addEventListener('click', event => {
      const item = event.target.closest('[data-index]');
      if (item) chooseMember(Number(item.dataset.index));
    });

    byId('seasonSelect').addEventListener('change', event => {
      showMember(dashboard.member.id, Number(event.target.value));
    });

    byId('backButton').addEventListener('click', () => switchMember(me.id));

    byId('rankToggle').addEventListener('click', () => {
      showAllRanks = !showAllRanks;
      renderRanking();
    });

    byId('rankList').addEventListener('click', event => {
      const item = event.target.closest('[data-member-id]');
      if (item) switchMember(Number(item.dataset.memberId));
    });
  }

  init().catch(showLoadError);
})();
