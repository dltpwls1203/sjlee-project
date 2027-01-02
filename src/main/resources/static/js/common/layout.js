// 공통 메뉴 (layout/sidebar.html)
document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
        await fetch("/api/auth/logout", { method: "POST" });
        location.href = "/members/login";
    } catch (e) {
        console.error(e);
        alert("로그아웃 중 오류가 발생했습니다.");
    }
});
