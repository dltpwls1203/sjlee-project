package com.sjlee.web.toy.attendance.repository;

import com.sjlee.web.toy.attendance.domain.AttendStatus;
import com.sjlee.web.toy.attendance.domain.Attendance;
import com.sjlee.web.toy.attendance.dto.AttendanceList;
import com.sjlee.web.toy.match.domain.Match;
import com.sjlee.web.toy.match.domain.MatchStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AttendanceRepository extends JpaRepository<Attendance, Long> {
    @Query("""
    select new com.sjlee.web.toy.attendance.dto.AttendanceList(
        p.id,
        p.name,
        coalesce(a.attendStatus, 'ABSENT'),
        m.id
    )
    from Match m
    join Player p
        on p.teamId = m.teamId
    left join Attendance a
        on a.matchId = m.id
        and a.playerId = p.id
    where m.id = :matchId
    order by a.attendStatus, p.name
    
""")
    List<AttendanceList> findAttendanceByMatchId(Long matchId);

    Optional<Attendance> findByMatchIdAndPlayerId(Long matchId, Long playerId);

    List<Attendance> findByMatchIdInAndAttendStatusIn(List<Long> matchIds, List<AttendStatus> statuses);

    // 선수별 첫 출석 경기 일시 (연도 상관없이 완료된 경기 전체)
    @Query("""
    select a.playerId as playerId, min(m.matchAt) as matchAt
    from Attendance a
    join Match m
        on m.id = a.matchId
    where m.teamId = :teamId
        and m.status = :matchStatus
        and a.attendStatus in :statuses
    group by a.playerId
""")
    List<FirstAttendance> findFirstAttendances(Long teamId, MatchStatus matchStatus, List<AttendStatus> statuses);

    interface FirstAttendance {
        Long getPlayerId();

        LocalDateTime getMatchAt();
    }
}
