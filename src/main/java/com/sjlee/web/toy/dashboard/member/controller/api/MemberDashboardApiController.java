package com.sjlee.web.toy.dashboard.member.controller.api;

import com.sjlee.web.toy.dashboard.member.dto.PlayerDashboard;
import com.sjlee.web.toy.dashboard.member.dto.PlayerProfile;
import com.sjlee.web.toy.dashboard.member.dto.PlayerSearchItem;
import com.sjlee.web.toy.dashboard.member.service.MemberDashboardService;
import com.sjlee.web.toy.global.interceptor.LoginInterceptor;
import com.sjlee.web.toy.global.response.ApiResponse;
import com.sjlee.web.toy.member.domain.Member;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 회원용 대시보드 API. 로그인 여부는 LoginInterceptor에서 확인합니다.
 */
@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class MemberDashboardApiController {

    private final MemberDashboardService memberDashboardService;

    @GetMapping("/me")
    public ApiResponse<PlayerProfile> me(
            @SessionAttribute(LoginInterceptor.LOGIN_MEMBER) Member member) {
        return ApiResponse.success(memberDashboardService.getMe(member));
    }

    @GetMapping("/players")
    public ApiResponse<List<PlayerSearchItem>> players(
            @SessionAttribute(LoginInterceptor.LOGIN_MEMBER) Member member,
            @RequestParam(name = "year", required = false) Integer year) {
        return ApiResponse.success(memberDashboardService.getPlayers(member, year));
    }

    @GetMapping("/players/{playerId}")
    public ApiResponse<PlayerDashboard> dashboard(
            @SessionAttribute(LoginInterceptor.LOGIN_MEMBER) Member member,
            @PathVariable("playerId") Long playerId,
            @RequestParam(name = "year", required = false) Integer year) {
        return ApiResponse.success(memberDashboardService.getDashboard(member, playerId, year));
    }
}
