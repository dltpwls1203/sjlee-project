package com.sjlee.web.toy.home;

import com.sjlee.web.toy.global.interceptor.LoginInterceptor;
import com.sjlee.web.toy.member.domain.Member;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.SessionAttribute;

@Controller
public class HomeController {

    // 첫 주소로 들어오면 로그인 상태에 맞는 화면으로 이동
    @GetMapping("/")
    public String home(
            @SessionAttribute(name = LoginInterceptor.LOGIN_MEMBER, required = false) Member member) {
        return member == null ? "redirect:/members/login" : "redirect:/members/home";
    }
}
