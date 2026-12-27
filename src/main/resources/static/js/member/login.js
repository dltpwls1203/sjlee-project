/* ==============================================================
   로그인 페이지
   ============================================================== */

(function () {
  'use strict';

  const form = document.getElementById('loginForm');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const submitButton = document.getElementById('loginBtn');
  const errorText = document.getElementById('loginError');

  function clearError() {
    errorText.textContent = '';
    emailInput.removeAttribute('aria-invalid');
    passwordInput.removeAttribute('aria-invalid');
  }

  function showError(message, input) {
    errorText.textContent = message;
    if (!input) return;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    clearError();

    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();

    if (!email) return showError('이메일을 입력해 주세요.', emailInput);
    if (!password) return showError('비밀번호를 입력해 주세요.', passwordInput);

    submitButton.disabled = true;
    try {
      await api.login(email, password);
      location.href = '/members/home';
    } catch (error) {
      console.error(error);
      showError(error.message);
    } finally {
      submitButton.disabled = false;
    }
  });
})();
