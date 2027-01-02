package com.sjlee.web.toy.dashboard.member.dto;

import com.sjlee.web.toy.match.domain.MatchResult;

import java.time.LocalDate;
import java.util.List;

/**
 * 선수 한 명의 시즌(연도) 대시보드
 */
public record PlayerDashboard(
        int season,
        List<Integer> seasons,      // 고를 수 있는 연도. 최신순, 올해는 항상 포함
        PlayerProfile member,
        Summary summary,
        List<AttendanceTrend> attendanceTrend,
        List<WinRateTrend> winRateTrend,
        List<MatchRecord> records,
        MatchRecord teamRecord,     // 팀 전체 성적. 경기가 없으면 null
        List<RecentMatch> recentMatches,
        List<AttendanceDay> attendance,
        List<Ranking> ranking
) {

    // totalCount는 가입 후 열린 경기 수
    public record Summary(
            int attendanceRate, int attendanceCount, int totalCount, int teamAttendanceRate,
            int winRate, int win, int draw, int lose,
            int streak, int bestStreak
    ) {
    }

    // 월별 누적 출석률 (team은 팀 평균). 그 달까지 가입 후 경기가 없으면 null
    public record AttendanceTrend(int month, Integer mine, Integer team) {
    }

    // 월별 누적 승률. 그 달까지 경기가 없으면 null
    public record WinRateTrend(int month, Integer mine, Integer team) {
    }

    // recent는 3, 5, 10. 전체 경기는 null
    public record MatchRecord(Integer recent, int win, int draw, int lose, int rate) {
    }

    public record RecentMatch(LocalDate date, MatchResult result, String score) {
    }

    // type은 MATCH(외부 경기) 또는 GAME(자체게임)
    public record AttendanceDay(LocalDate date, String type, boolean attended) {
    }

    public record Ranking(int rank, Long id, String name, int attendanceRate) {
    }
}
