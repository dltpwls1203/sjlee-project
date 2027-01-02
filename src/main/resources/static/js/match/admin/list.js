document.addEventListener("DOMContentLoaded", initMatchList);

function initMatchList() {
    initYearFilter();
    bindSearchEvent();
    loadMatchList();
}

/* =====================
 * 연도 (기본값: 올해, 비우면 전체)
 * ===================== */
function initYearFilter() {
    const yearInput = document.getElementById("matchYear");
    const monthInput = document.getElementById("matchMonth");

    // defaultValue로 넣어야 초기화 버튼을 눌러도 올해로 돌아감
    yearInput.defaultValue = new Date().getFullYear();

    // 연도와 경기일의 연도가 어긋나지 않게 맞춤
    monthInput.addEventListener("change", () => {
        if (monthInput.value) yearInput.value = monthInput.value.split("-")[0];
    });
    yearInput.addEventListener("change", () => {
        if (yearInput.value && !monthInput.value.startsWith(yearInput.value)) monthInput.value = "";
    });
}

/* =====================
 * Main
 * ===================== */
async function loadMatchList(page = 0) {

    try {
        const condition = getSearchCondition();

        const result = await fetchMatchList(page, condition);

        if (!result.success) {
            showError(result.error?.message || "경기 목록을 불러오지 못했습니다.");
            return;
        }

        renderMatchList(result.data.content, result.data.page, result.data.size);

        renderPagination(result.data,
            (nextPage) => loadMatchList(nextPage));

    } catch (err) {

        console.error(err);
        showError("서버와 통신 중 오류가 발생했습니다.");

    }

}

/* =====================
 * 검색 이벤트
 * ===================== */
function bindSearchEvent() {

    document.getElementById("btnSearch")
        ?.addEventListener("click", () => loadMatchList());

    document.getElementById("btnReset")
        ?.addEventListener("click", () => {
            document.getElementById("searchForm").reset();
            loadMatchList();
        });

    document.getElementById("searchForm")
        ?.addEventListener("submit", (e) => {
            e.preventDefault();
            loadMatchList();
        });
}

/* =====================
 * 검색조건
 * ===================== */
function getSearchCondition() {

    return {
        matchYear : document.getElementById("matchYear")?.value ?? "",
        matchMonth : document.getElementById("matchMonth")?.value ?? "",
        opponentName : document.getElementById("opponentName")?.value.trim() ?? "",
        result : document.getElementById("result")?.value ?? "",
        matchType : document.getElementById("matchType")?.value ?? "",
        groundName : document.getElementById("groundName")?.value.trim() ?? ""
    };

}

/* =====================
 * 매치 목록 API
 * ===================== */
async function fetchMatchList(page = 0, condition = {}) {

    const params = new URLSearchParams();

    params.append("page", page);
    params.append("size", 10);

    if (condition.matchYear) {
        params.append("matchYear", condition.matchYear);
    }

    if (condition.matchMonth) {
        params.append("matchMonth", condition.matchMonth);
    }

    if (condition.opponentName) {
        params.append("opponentName", condition.opponentName);
    }

    if (condition.result) {
        params.append("result", condition.result);
    }

    if (condition.matchType) {
        params.append("matchType", condition.matchType);
    }

    if (condition.groundName) {
        params.append("groundName", condition.groundName);
    }


    const response = await fetch(`/api/matches?${params.toString()}`, {
        method: "GET",
        headers: {
            "Accept": "application/json"
        }
    });

    if (!response.ok) {
        throw new Error("HTTP error " + response.status);
    }

    return response.json();
}

/* =====================
 * Render
 * ===================== */
function renderMatchList(matches, page, size) {
    const tbody = document.getElementById("matchTableBody");

    if (!tbody) return;

    if (!matches || matches.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="cell-center">등록된 경기가 없습니다.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = matches
        .map((match, index) => createMatchRow(match, index, page, size))
        .join("");
}

function createMatchRow(match, index, page, size) {
    const rowNumber = page * size + index + 1;

    return `
        <tr>
            <td>${rowNumber}</td>
            <td>${formatDateWithDay(match.matchAt)}</td>
            <td>${renderGround(match.groundName, match.playersPerTeam)}</td>
            <td>${renderOpponentName(match.opponentTeamName, match.matchType)}</td>
            <td>${renderResult(match.result, match.matchType, match.ourScore, match.opponentScore)}</td>
            <td>${renderStatus(match.status)}</td>
            <td>${match.attendanceCount}</td>
            <td>
                <button type="button"
                        class="btn btn-soft btn-small"
                        title="상세보기"
                        onclick="goToMatchDetail(${match.matchId})">
                    상세
                </button>
            </td>
        </tr>
    `;
}

/* =====================
 * 날짜 포멧
 * ===================== */
function formatDateWithDay(isoDate) {
    if (!isoDate) return "-";

    const d = new Date(isoDate);

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");

    const days = ["일", "월", "화", "수", "목", "금", "토"];
    const day = days[d.getDay()];

    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");

    return `${yyyy}.${mm}.${dd} (${day}) ${hh}:${min}`;
}

function showError(message) {
    alert(message); // 추후 공통 error UI로 교체 가능
}

/* =====================
 * DB 결과 코드 → 화면 표시 텍스트 변환
 * (WIN/DRAW/LOSE → 승/무/패)
 * ===================== */
function renderResult(result, matchType, ourScore, opponentScore) {

    if (matchType === 'INTERNAL') {
        return `<span class="badge">자체전</span>`;
    }

    const map = {
        WIN:  `<span class="badge badge-win">승</span>`,
        DRAW: `<span class="badge badge-draw">무</span>`,
        LOSE: `<span class="badge badge-lose">패</span>`
    };

    const resultText = map[result] ?? `<span class="badge">-</span>`;

    if (ourScore == null || opponentScore == null) {
        return resultText;
    }

    if (ourScore === 0 && opponentScore === 0) {
        return resultText;
    }

    return `${resultText} (${ourScore} : ${opponentScore})`;
}

/* =====================
 * DB 결과 코드 → 화면 표시 텍스트 변환
 * (SCHEDULED/DONE/CANCELED/POSTPONE → 예정/종료/취소/연기)
 * ===================== */
function renderStatus(status) {
    if (!status) {
        return `-`;
    }

    const map = {
        SCHEDULED:  `예정`,
        DONE:  `종료`,
        CANCELED:  `취소`,
        POSTPONE:  `연기`

    };

    return map[status] ?? `-`;
}

/* =====================
 * 상대팀 이름
 * (INTERNAL → 자체전)
 * ===================== */
function renderOpponentName(name, matchType) {
    if (matchType === 'INTERNAL') {
        return '자체전';
    }
    return name ?? '-';
}

function renderGround(name, playersPerTeam) {
    if (!name) return "-";
    return playersPerTeam ? `${name} (${playersPerTeam} vs ${playersPerTeam})` : name;
}

function goToMatchDetail(matchId) {
    window.location.href = `/admin/matches/detail/${matchId}`;
}