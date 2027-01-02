package com.sjlee.web.toy.dashboard.member.service;

import com.sjlee.web.toy.attendance.domain.AttendStatus;
import com.sjlee.web.toy.attendance.domain.Attendance;
import com.sjlee.web.toy.attendance.repository.AttendanceRepository;
import com.sjlee.web.toy.dashboard.member.dto.PlayerDashboard;
import com.sjlee.web.toy.match.domain.Match;
import com.sjlee.web.toy.match.domain.MatchResult;
import com.sjlee.web.toy.match.domain.MatchStatus;
import com.sjlee.web.toy.match.domain.MatchType;
import com.sjlee.web.toy.match.repository.MatchRepository;
import com.sjlee.web.toy.member.domain.Member;
import com.sjlee.web.toy.player.domain.Player;
import com.sjlee.web.toy.player.repository.PlayerRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.BeanUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MemberDashboardServiceTest {

    @InjectMocks
    private MemberDashboardService service;
    @Mock
    private PlayerRepository playerRepository;
    @Mock
    private MatchRepository matchRepository;
    @Mock
    private AttendanceRepository attendanceRepository;

    private final Member member = create(Member.class, "id", 100L, "name", "회원");
    private final Player me = player(1L, 1L);
    private final Player teammate = player(2L, 1L);

    @BeforeEach
    void setUp() {
        lenient().when(playerRepository.findFirstByMemberIdOrderById(100L)).thenReturn(Optional.of(me));
        lenient().when(playerRepository.findById(1L)).thenReturn(Optional.of(me));
        lenient().when(playerRepository.findByTeamIdAndUseYnOrderByName(1L, "Y"))
                .thenReturn(List.of(teammate, me));
    }

    @Test
    void 출석과_승률을_집계한다() {
        // 나: 승, 패, 자체게임 출석(지각 포함) / 팀원: 첫 경기만 출석
        givenMatches(
                match(1L, MatchType.EXTERNAL, MatchResult.WIN),
                match(2L, MatchType.EXTERNAL, MatchResult.WIN),
                match(3L, MatchType.EXTERNAL, MatchResult.LOSE),
                match(4L, MatchType.INTERNAL, MatchResult.DRAW));
        lenient().when(attendanceRepository.findByMatchIdInAndAttendStatusIn(any(), any())).thenReturn(List.of(
                attendance(1L, 1L), attendance(3L, 1L), attendance(4L, 1L), attendance(1L, 2L)));

        PlayerDashboard result = service.getDashboard(member, 1L, null);

        assertThat(result.summary()).isEqualTo(
                new PlayerDashboard.Summary(75, 3, 4, 50, 50, 1, 0, 1, 2, 2));
        assertThat(result.attendance()).extracting(PlayerDashboard.AttendanceDay::attended)
                .containsExactly(true, false, true, true);
        assertThat(result.recentMatches()).extracting(PlayerDashboard.RecentMatch::result)
                .containsExactly(MatchResult.LOSE, MatchResult.WIN);
        assertThat(result.ranking()).extracting(PlayerDashboard.Ranking::id).containsExactly(1L, 2L);
        assertThat(result.attendanceTrend()).hasSize(LocalDate.now().getMonthValue());
        assertThat(result.winRateTrend().get(0).team()).isEqualTo(67);
        assertThat(result.teamRecord()).isEqualTo(new PlayerDashboard.MatchRecord(null, 2, 0, 1, 67));
    }

    @Test
    void 가입_전_경기는_출석률에서_뺀다() {
        givenSixMatches();
        // 팀원: 4번째 경기부터 가입해서 5, 6번째 경기 출석 (가입 전 1번째 경기 출석은 제외)
        ReflectionTestUtils.setField(teammate, "joinAt", day(4));
        givenAttendances(attendance(1L, 2L), attendance(5L, 2L), attendance(6L, 2L),
                attendance(1L, 1L), attendance(2L, 1L), attendance(3L, 1L));
        lenient().when(playerRepository.findById(2L)).thenReturn(Optional.of(teammate));

        PlayerDashboard result = service.getDashboard(member, 2L, null);

        assertThat(result.summary().attendanceRate()).isEqualTo(67);
        assertThat(result.summary().attendanceCount()).isEqualTo(2);
        assertThat(result.summary().totalCount()).isEqualTo(3);
        assertThat(result.summary().teamAttendanceRate()).isEqualTo(58); // (66.7 + 50) / 2
        assertThat(result.attendance()).extracting(PlayerDashboard.AttendanceDay::date)
                .containsExactly(day(4), day(5), day(6));
        assertThat(service.getPlayers(member, null).get(0).attendanceRate()).isEqualTo(67);
        // 가입 후 3경기라 순위에는 없음
        assertThat(result.ranking()).extracting(PlayerDashboard.Ranking::id).containsExactly(1L);
    }

    @Test
    void 가입일이_없으면_첫_출석일과_등록일_중_빠른_날부터_센다() {
        givenSixMatches();
        givenAttendances(attendance(2L, 1L));
        ReflectionTestUtils.setField(me, "createdAt", day(4).atStartOfDay());

        AttendanceRepository.FirstAttendance first = mock(AttendanceRepository.FirstAttendance.class);
        when(first.getPlayerId()).thenReturn(1L);
        when(first.getMatchAt()).thenReturn(day(2).atTime(10, 0));
        when(attendanceRepository.findFirstAttendances(any(), any(), any())).thenReturn(List.of(first));
        assertThat(service.getDashboard(member, 1L, null).summary().totalCount()).isEqualTo(5);

        when(attendanceRepository.findFirstAttendances(any(), any(), any())).thenReturn(List.of());
        assertThat(service.getDashboard(member, 1L, null).summary().totalCount()).isEqualTo(3);
    }

    @Test
    void 경기가_없어도_조회된다() {
        givenMatches();

        PlayerDashboard result = service.getDashboard(member, 1L, null);

        assertThat(result.summary().attendanceRate()).isZero();
        assertThat(result.records()).isEmpty();
        assertThat(result.winRateTrend().get(0).mine()).isNull();
    }

    @Test
    void 지난_연도를_고르면_그_해_전체를_집계한다() {
        int lastYear = LocalDate.now().getYear() - 1;
        Match match = match(1L, MatchType.EXTERNAL, MatchResult.WIN);
        ReflectionTestUtils.setField(match, "matchAt", LocalDate.of(lastYear, 12, 31).atTime(10, 0));
        ReflectionTestUtils.setField(me, "joinAt", LocalDate.of(lastYear, 1, 1));
        when(matchRepository
                .findByTeamIdAndStatusAndMatchAtGreaterThanEqualAndMatchAtLessThanOrderByMatchAtAscIdAsc(
                        1L, MatchStatus.DONE,
                        LocalDate.of(lastYear, 1, 1).atStartOfDay(),
                        LocalDate.of(lastYear + 1, 1, 1).atStartOfDay())).thenReturn(List.of(match));
        when(matchRepository.findMatchYears(1L, MatchStatus.DONE)).thenReturn(List.of(lastYear));
        givenAttendances(attendance(1L, 1L));

        PlayerDashboard result = service.getDashboard(member, 1L, lastYear);

        assertThat(result.season()).isEqualTo(lastYear);
        assertThat(result.seasons()).containsExactly(lastYear + 1, lastYear);
        assertThat(result.summary().attendanceCount()).isEqualTo(1);
        assertThat(result.attendanceTrend()).hasSize(12);
    }

    @Test
    void 미래_연도는_볼_수_없다() {
        assertThatThrownBy(() -> service.getDashboard(member, 1L, LocalDate.now().getYear() + 1))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void 다른_팀_선수는_볼_수_없다() {
        lenient().when(playerRepository.findById(3L)).thenReturn(Optional.of(player(3L, 2L)));

        assertThatThrownBy(() -> service.getDashboard(member, 3L, null))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void 연결된_선수가_없으면_id가_null이다() {
        lenient().when(playerRepository.findFirstByMemberIdOrderById(100L)).thenReturn(Optional.empty());

        assertThat(service.getMe(member).id()).isNull();
        assertThat(service.getPlayers(member, null)).isEmpty();
    }

    private void givenMatches(Match... matches) {
        lenient().when(matchRepository
                .findByTeamIdAndStatusAndMatchAtGreaterThanEqualAndMatchAtLessThanOrderByMatchAtAscIdAsc(
                        any(), any(), any(), any())).thenReturn(List.of(matches));
    }

    // 1월 1일부터 6일까지 하루 한 경기
    private void givenSixMatches() {
        givenMatches(LongStream.rangeClosed(1, 6).mapToObj(id -> {
            Match match = match(id, MatchType.EXTERNAL, MatchResult.WIN);
            ReflectionTestUtils.setField(match, "matchAt", day((int) id).atTime(10, 0));
            return match;
        }).toArray(Match[]::new));
    }

    private void givenAttendances(Attendance... attendances) {
        when(attendanceRepository.findByMatchIdInAndAttendStatusIn(any(), any())).thenReturn(List.of(attendances));
    }

    private static LocalDate day(int dayOfYear) {
        return LocalDate.now().withDayOfYear(dayOfYear);
    }

    private static Player player(Long id, Long teamId) {
        return create(Player.class, "id", id, "teamId", teamId, "name", "선수" + id,
                "createdAt", LocalDate.now().withDayOfYear(1).atStartOfDay());
    }

    private static Match match(Long id, MatchType type, MatchResult result) {
        return create(Match.class, "id", id, "matchType", type, "result", result,
                "ourScore", 1, "opponentScore", 0,
                "matchAt", LocalDate.now().withDayOfYear(1).atStartOfDay());
    }

    private static Attendance attendance(Long matchId, Long playerId) {
        Attendance attendance = new Attendance(matchId, playerId);
        attendance.changeAttendStatus(AttendStatus.LATE);
        return attendance;
    }

    private static <T> T create(Class<T> type, Object... fields) {
        try {
            var constructor = type.getDeclaredConstructor();
            T target = BeanUtils.instantiateClass(constructor);
            for (int i = 0; i < fields.length; i += 2) {
                ReflectionTestUtils.setField(target, (String) fields[i], fields[i + 1]);
            }
            return target;
        } catch (NoSuchMethodException e) {
            throw new IllegalStateException(e);
        }
    }
}
