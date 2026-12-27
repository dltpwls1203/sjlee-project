document.addEventListener("DOMContentLoaded", initGroundList);

function initGroundList() {
    loadGroundList();
}

/* =====================
 * Main
 * ===================== */

async function loadGroundList(page = 0, keyword = "") {
    try {
        const result = await fetchGroundList(page, keyword);

        if (!result.success) {
            showError(result.error?.message || "구장 목록을 불러오지 못했습니다.");
            return;
        }

        renderGroundList(result.data.content, result.data.page, result.data.size);
        renderPagination(result.data, (nextPage) => loadGroundList(nextPage, keyword));

    } catch (err) {
        console.error(err);
        showError("서버와 통신 중 오류가 발생했습니다.");
    }
}

/* =====================
 * 구장 목록 API
 * ===================== */
async function fetchGroundList(page = 0, keyword = "") {

    const params = new URLSearchParams();

    params.append("page", page);
    params.append("size", 10);

    const response = await fetch(`/api/grounds?${params.toString()}`, {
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
function renderGroundList(grounds, page, size) {
    const tbody = document.getElementById("groundTableBody");

    if (!tbody) return;

    if (!grounds || grounds.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="cell-center">등록된 구장이 없습니다.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = grounds
        .map((ground, index) => createGroundRow(ground, index, page, size))
        .join("");
}

function createGroundRow(ground, index, page, size) {
    const rowNumber = page * size + index + 1;

    return `
        <tr>
            <td>${rowNumber}</td>
            <td>${ground.name}</td>
            <td class="cell-wrap">${ground.location ?? "-"}</td>
            <td>${formatFieldSize(ground.fieldWidth, ground.fieldLength)}</td>
            <td>${formatPlayers(ground.playerPerTeam)}</td>
            <td>${formatRentalFee(ground.rentalFee)}</td>
        </tr>
    `;
}

function formatPlayers(count) {
    if (!count) return "-";
    return `${count} vs ${count}`;
}

function formatFieldSize(width, length) {
    if (!width || !length) return "-";
    return `${width}m × ${length}m`;
}

function formatRentalFee(rentalFee) {
    if (rentalFee == null) return "-";
    return rentalFee.toLocaleString() + "원";
}

function showError(message) {
    alert(message); // 추후 공통 error UI로 교체 가능
}
