/* ==============================================================
   서버 호출 모음 (login.js, dashboard.js에서 사용)
   응답은 모두 ApiResponse { success, data, error } 형식입니다.
   ============================================================== */

(function () {
  'use strict';

  async function request(url, options) {
    const response = await fetch(url, options);
    const result = await response.json().catch(() => null);

    if (!response.ok || !result || !result.success) {
      const error = new Error(result?.error?.message || '서버와 통신 중 오류가 발생했어요.');
      error.status = response.status;
      throw error;
    }
    return result.data;
  }

  window.api = {
    // { role }
    login(email, password) {
      return request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
    },

    // { id, name, position } 연결된 선수가 없으면 id가 null
    getMe() {
      return request('/api/dashboard/me');
    },

    // [{ id, name, position, attendanceRate }]
    // year를 비우면 올해
    getMembers(year) {
      return request(`/api/dashboard/players${year ? `?year=${year}` : ''}`);
    },

    getDashboard(playerId, year) {
      return request(`/api/dashboard/players/${playerId}${year ? `?year=${year}` : ''}`);
    }
  };
})();
