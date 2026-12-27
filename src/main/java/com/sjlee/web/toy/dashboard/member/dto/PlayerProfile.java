package com.sjlee.web.toy.dashboard.member.dto;

import com.sjlee.web.toy.player.domain.Player;

/**
 * 선수 기본 정보. 로그인한 회원에 연결된 선수가 없으면 id는 null
 */
public record PlayerProfile(Long id, String name, String position) {

    public static PlayerProfile from(Player player) {
        return new PlayerProfile(player.getId(), player.getName(), player.getPosition());
    }
}
