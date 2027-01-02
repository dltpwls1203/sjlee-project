package com.sjlee.web.toy.dashboard.member.service;

import com.sjlee.web.toy.attendance.domain.AttendStatus;
import com.sjlee.web.toy.attendance.domain.Attendance;
import com.sjlee.web.toy.attendance.repository.AttendanceRepository;
import com.sjlee.web.toy.dashboard.member.dto.PlayerDashboard;
import com.sjlee.web.toy.dashboard.member.dto.PlayerDashboard.*;
import com.sjlee.web.toy.dashboard.member.dto.PlayerProfile;
import com.sjlee.web.toy.dashboard.member.dto.PlayerSearchItem;
import com.sjlee.web.toy.match.domain.Match;
import com.sjlee.web.toy.match.domain.MatchResult;
import com.sjlee.web.toy.match.domain.MatchStatus;
import com.sjlee.web.toy.match.domain.MatchType;
import com.sjlee.web.toy.match.repository.MatchRepository;
import com.sjlee.web.toy.member.domain.Member;
import com.sjlee.web.toy.player.domain.Player;
import com.sjlee.web.toy.player.domain.PlayerStatus;
import com.sjlee.web.toy.player.domain.PlayerType;
import com.sjlee.web.toy.player.repository.PlayerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/**
 * 회원용 대시보드 조회. 선택한 연도(기본값: 올해)에 완료된 경기만 집계합니다.
 * 출석률은 선수가 가입한 뒤에 열린 경기만 셉니다.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MemberDashboardService {

    private static final List<AttendStatus> ATTENDED = List.of(AttendStatus.ATTEND, AttendStatus.LATE);
    private static final int MIN_YEAR = 2000;
    private static final int RANKING_MIN_MATCHES = 5; // 가입 후 이만큼 경기가 있어야 순위에 포함

    private final PlayerRepository playerRepository;
    private final MatchRepository matchRepository;
    private final AttendanceRepository attendanceRepository;

    /**
     * 로그인한 회원의 선수 정보
     */
    public PlayerProfile getMe(Member member) {
        return playerRepository.findFirstByMemberIdOrderById(member.getId())
                .map(PlayerProfile::from)
                .orElseGet(() -> new PlayerProfile(null, member.getName(), null));
    }

    /**
     * 같은 팀 선수 목록 (검색용)
     */
    public List<PlayerSearchItem> getPlayers(Member member, Integer year) {
        return playerRepository.findFirstByMemberIdOrderById(member.getId())
                .map(me -> {
                    Season season = loadSeason(me.getTeamId(), year);
                    return season.players().stream()
                            .map(player -> new PlayerSearchItem(
                                    player.getId(), player.getName(), player.getPosition(),
                                    rounded(season.attendanceRate(player, 12))))
                            .toList();
                })
                .orElseGet(List::of);
    }

    /**
     * 선수 대시보드. 같은 팀 선수만 볼 수 있습니다.
     */
    public PlayerDashboard getDashboard(Member member, Long playerId, Integer year) {
        Player me = playerRepository.findFirstByMemberIdOrderById(member.getId())
                .orElseThrow(this::playerNotFound);
        Player player = playerRepository.findById(playerId)
                .filter(found -> found.getTeamId().equals(me.getTeamId()))
                .orElseThrow(this::playerNotFound);

        Season season = loadSeason(me.getTeamId(), year);
        List<Match> attended = season.attendedMatches(player);
        List<Match> eligible = season.eligibleMatches(player);
        List<Match> played = resultMatches(attended);
        List<Match> teamPlayed = resultMatches(season.matches());

        return new PlayerDashboard(
                season.year(),
                findSeasons(me.getTeamId()),
                PlayerProfile.from(player),
                buildSummary(season, player, attended, played),
                months(season).map(month -> new AttendanceTrend(
                        month,
                        nullableRounded(season.attendanceRate(player, month)),
                        nullableRounded(season.averageAttendanceRate(month)))).toList(),
                months(season).map(month -> new WinRateTrend(
                        month,
                        winRate(untilMonth(played, month)),
                        winRate(untilMonth(teamPlayed, month)))).toList(),
                buildRecords(played),
                teamPlayed.isEmpty() ? null : toRecord(null, teamPlayed),
                buildRecentMatches(played),
                eligible.stream().map(match -> new AttendanceDay(
                        match.getMatchAt().toLocalDate(),
                        match.getMatchType() == MatchType.INTERNAL ? "GAME" : "MATCH",
                        attended.contains(match))).toList(),
                buildRanking(season)
        );
    }


    /* =====================
     * 조회
     * ===================== */
    private List<Integer> findSeasons(Long teamId) {
        int thisYear = LocalDate.now().getYear();
        return Stream.concat(Stream.of(thisYear), matchRepository.findMatchYears(teamId, MatchStatus.DONE).stream())
                .filter(year -> year <= thisYear)
                .distinct()
                .sorted(Comparator.reverseOrder())
                .toList();
    }

    // year가 없으면 올해. 올해는 오늘까지, 지난 연도는 12월 31일까지 집계
    private Season loadSeason(Long teamId, Integer year) {
        LocalDate today = LocalDate.now();
        if (year != null && (year < MIN_YEAR || year > today.getYear())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "조회할 수 없는 연도입니다.");
        }
        LocalDate lastDay = year == null || year == today.getYear() ? today : LocalDate.of(year, 12, 31);
        LocalDate firstDay = lastDay.withDayOfYear(1);

        List<Match> matches = matchRepository
                .findByTeamIdAndStatusAndMatchAtGreaterThanEqualAndMatchAtLessThanOrderByMatchAtAscIdAsc(
                        teamId, MatchStatus.DONE,
                        firstDay.atStartOfDay(), lastDay.plusDays(1).atStartOfDay());

        // 활동 중인 정규 선수만 팀 평균과 순위에 포함
        List<Player> players = playerRepository.findByTeamIdAndUseYnOrderByName(teamId, "Y").stream()
                .filter(player -> player.getStatus() != PlayerStatus.INACTIVE
                        && player.getStatus() != PlayerStatus.WITHDRAWN
                        && player.getPlayerType() != PlayerType.GUEST)
                .toList();

        List<Long> matchIds = matches.stream().map(Match::getId).toList();
        List<Attendance> attendances = matchIds.isEmpty() ? List.of()
                : attendanceRepository.findByMatchIdInAndAttendStatusIn(matchIds, ATTENDED);
        Map<Long, Set<Long>> attendedIds = attendances.stream().collect(Collectors.groupingBy(
                Attendance::getPlayerId,
                Collectors.mapping(Attendance::getMatchId, Collectors.toSet())));

        Map<Long, LocalDate> firstAttendedDates = attendanceRepository
                .findFirstAttendances(teamId, MatchStatus.DONE, ATTENDED).stream()
                .collect(Collectors.toMap(
                        AttendanceRepository.FirstAttendance::getPlayerId,
                        first -> first.getMatchAt().toLocalDate()));

        return new Season(lastDay, matches, players, attendedIds, firstAttendedDates);
    }

    private record Season(LocalDate lastDay, List<Match> matches, List<Player> players,
                          Map<Long, Set<Long>> attendedIds, Map<Long, LocalDate> firstAttendedDates) {

        int year() {
            return lastDay.getYear();
        }

        List<Match> attendedMatches(Player player) {
            Set<Long> ids = attendedIds.getOrDefault(player.getId(), Set.of());
            return matches.stream().filter(match -> ids.contains(match.getId())).toList();
        }

        // 가입일. 입력하지 않았으면 첫 출석일과 등록일 중 빠른 날
        LocalDate startDate(Player player) {
            if (player.getJoinAt() != null) return player.getJoinAt();

            LocalDate registered = player.getCreatedAt().toLocalDate();
            LocalDate firstAttended = firstAttendedDates.getOrDefault(player.getId(), registered);
            return firstAttended.isBefore(registered) ? firstAttended : registered;
        }

        // 출석률의 분모: 가입한 날부터 열린 경기
        List<Match> eligibleMatches(Player player) {
            LocalDate start = startDate(player);
            return matches.stream()
                    .filter(match -> !match.getMatchAt().toLocalDate().isBefore(start))
                    .toList();
        }

        // 그 달까지의 출석률(%). 가입 후 경기가 없으면 빈 값
        OptionalDouble attendanceRate(Player player, int month) {
            Set<Long> ids = attendedIds.getOrDefault(player.getId(), Set.of());
            List<Match> eligible = untilMonth(eligibleMatches(player), month);
            if (eligible.isEmpty()) return OptionalDouble.empty();

            long attended = eligible.stream().filter(match -> ids.contains(match.getId())).count();
            return OptionalDouble.of(attended * 100.0 / eligible.size());
        }

        // 선수별 출석률의 평균. 가입 후 경기가 없는 선수는 제외
        OptionalDouble averageAttendanceRate(int month) {
            return players.stream()
                    .flatMapToDouble(player -> attendanceRate(player, month).stream())
                    .average();
        }
    }


    /* =====================
     * 계산
     * ===================== */
    private Summary buildSummary(Season season, Player player, List<Match> attended, List<Match> played) {
        List<Match> eligible = season.eligibleMatches(player);
        int attendedCount = (int) eligible.stream().filter(attended::contains).count();
        int streak = 0;
        int bestStreak = 0;
        for (Match match : eligible) {
            streak = attended.contains(match) ? streak + 1 : 0;
            bestStreak = Math.max(bestStreak, streak);
        }

        return new Summary(
                rounded(season.attendanceRate(player, 12)), attendedCount, eligible.size(),
                rounded(season.averageAttendanceRate(12)),
                percent(count(played, MatchResult.WIN), played.size()),
                count(played, MatchResult.WIN),
                count(played, MatchResult.DRAW),
                count(played, MatchResult.LOSE),
                streak, bestStreak);
    }

    // 최근 3, 5, 10경기와 전체. 뛴 경기가 모자란 구간은 제외
    private List<MatchRecord> buildRecords(List<Match> played) {
        if (played.isEmpty()) return List.of();

        return Stream.concat(
                Stream.of(3, 5, 10)
                        .filter(size -> played.size() > size)
                        .map(size -> toRecord(size, lastMatches(played, size))),
                Stream.of(toRecord(null, played))
        ).toList();
    }

    private MatchRecord toRecord(Integer recent, List<Match> matches) {
        int win = count(matches, MatchResult.WIN);
        return new MatchRecord(recent, win,
                count(matches, MatchResult.DRAW),
                count(matches, MatchResult.LOSE),
                percent(win, matches.size()));
    }

    private List<RecentMatch> buildRecentMatches(List<Match> played) {
        List<Match> recent = new ArrayList<>(lastMatches(played, 10));
        Collections.reverse(recent);
        return recent.stream()
                .map(match -> new RecentMatch(
                        match.getMatchAt().toLocalDate(),
                        match.getResult(),
                        match.getOurScore() + ":" + match.getOpponentScore()))
                .toList();
    }

    // 출석률이 같으면 같은 순위. 시즌 초에는 열린 경기 수만큼만 요구
    private List<Ranking> buildRanking(Season season) {
        int minMatches = Math.max(1, Math.min(RANKING_MIN_MATCHES, season.matches().size()));
        List<Player> ranked = season.players().stream()
                .filter(player -> season.eligibleMatches(player).size() >= minMatches)
                .toList();
        Map<Long, Double> rates = ranked.stream().collect(Collectors.toMap(
                Player::getId, player -> season.attendanceRate(player, 12).orElse(0)));

        return ranked.stream()
                .sorted(Comparator.comparing((Player player) -> rates.get(player.getId())).reversed())
                .map(player -> {
                    double mine = rates.get(player.getId());
                    int rank = 1 + (int) rates.values().stream().filter(other -> other > mine).count();
                    return new Ranking(rank, player.getId(), player.getName(), (int) Math.round(mine));
                })
                .toList();
    }

    // 승패를 집계할 경기: 자체게임 제외
    private static List<Match> resultMatches(List<Match> matches) {
        return matches.stream()
                .filter(match -> match.getMatchType() != MatchType.INTERNAL && match.getResult() != null)
                .toList();
    }

    private static List<Match> untilMonth(List<Match> matches, int month) {
        return matches.stream().filter(match -> match.getMatchAt().getMonthValue() <= month).toList();
    }

    private static List<Match> lastMatches(List<Match> matches, int size) {
        return matches.subList(Math.max(0, matches.size() - size), matches.size());
    }

    // 1월부터 이번 달까지 (지난 연도는 12월까지)
    private static Stream<Integer> months(Season season) {
        return IntStream.rangeClosed(1, season.lastDay().getMonthValue()).boxed();
    }

    private static int count(List<Match> matches, MatchResult result) {
        return (int) matches.stream().filter(match -> match.getResult() == result).count();
    }

    // 승률 = 이긴 경기 / 전체 경기 (무승부 포함)
    private static Integer winRate(List<Match> matches) {
        return matches.isEmpty() ? null : percent(count(matches, MatchResult.WIN), matches.size());
    }

    private static int percent(int part, int whole) {
        return whole == 0 ? 0 : (int) Math.round(part * 100.0 / whole);
    }

    private static int rounded(OptionalDouble rate) {
        return (int) Math.round(rate.orElse(0));
    }

    private static Integer nullableRounded(OptionalDouble rate) {
        return rate.isPresent() ? rounded(rate) : null;
    }

    private ResponseStatusException playerNotFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "존재하지 않는 선수입니다.");
    }
}
