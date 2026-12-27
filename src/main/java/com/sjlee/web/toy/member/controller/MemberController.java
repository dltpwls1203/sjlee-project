package com.sjlee.web.toy.member.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;

@Controller
@RequiredArgsConstructor
@RequestMapping("/members")
public class MemberController {

    @GetMapping("/login")
    public String login(Model model) {
        return "member/login";
    }

    // 회원 대시보드
    @GetMapping("/home")
    public String home() {
        return "member/home";
    }
}
