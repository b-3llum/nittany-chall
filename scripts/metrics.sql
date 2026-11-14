-- Write-up metrics for the Nittany AI Challenge. Run with scripts/metrics.ps1 (prod, read-only).
-- @admin is the admin's user id. @ex = admin + any account filled by scripts/seed-demo.mjs (its fake activity must never
-- count), so the numbers reflect real users only.
SET @ex = CONCAT_WS(',', @admin, (SELECT GROUP_CONCAT(DISTINCT user_id) FROM interview_sessions WHERE id LIKE 'demo-%' AND user_id IS NOT NULL));

-- People
SELECT 'users_by_role' AS metric, role, COUNT(*) AS n FROM user WHERE NOT FIND_IN_SET(id, @ex) GROUP BY role;
SELECT 'visitors_started_onboarding' AS metric, COUNT(*) AS n FROM onboarding_state WHERE user_id IS NULL OR NOT FIND_IN_SET(user_id, @ex);

-- Funnel: started -> mini interview -> report -> account -> full interview -> hands-on -> mentor request
SELECT 'funnel' AS metric,
  (SELECT COUNT(*) FROM onboarding_state WHERE user_id IS NULL OR NOT FIND_IN_SET(user_id, @ex)) AS started_onboarding,
  (SELECT COUNT(DISTINCT COALESCE(user_id, anon_id)) FROM interview_sessions WHERE mode = 'mini' AND NOT FIND_IN_SET(COALESCE(user_id,''), @ex)) AS took_mini,
  (SELECT COUNT(DISTINCT COALESCE(user_id, anon_id)) FROM interview_sessions WHERE mode = 'mini' AND status = 'diagnosed' AND NOT FIND_IN_SET(COALESCE(user_id,''), @ex)) AS got_report,
  (SELECT COUNT(*) FROM user WHERE role = 'student' AND NOT FIND_IN_SET(id, @ex)) AS student_accounts,
  (SELECT COUNT(DISTINCT user_id) FROM interview_sessions WHERE mode = 'full' AND user_id IS NOT NULL AND NOT FIND_IN_SET(user_id, @ex)) AS did_full_interview,
  (SELECT COUNT(DISTINCT COALESCE(user_id, anon_id)) FROM attempts WHERE NOT FIND_IN_SET(COALESCE(user_id,''), @ex)) AS did_hands_on,
  (SELECT COUNT(DISTINCT student_id) FROM connection_requests WHERE NOT FIND_IN_SET(student_id, @ex)) AS asked_a_mentor;

-- Interviews
SELECT 'interviews' AS metric, mode, status, COUNT(*) AS n FROM interview_sessions WHERE NOT FIND_IN_SET(COALESCE(user_id,''), @ex) GROUP BY mode, status;
SELECT 'interviews_by_track' AS metric, track_id, COUNT(*) AS n FROM interview_sessions WHERE NOT FIND_IN_SET(COALESCE(user_id,''), @ex) GROUP BY track_id;
SELECT 'interview_minutes' AS metric, mode, COUNT(*) AS n,
  ROUND(AVG(TIMESTAMPDIFF(SECOND, created_at, ended_at)) / 60, 1) AS avg_min
FROM interview_sessions WHERE ended_at IS NOT NULL AND NOT FIND_IN_SET(COALESCE(user_id,''), @ex) GROUP BY mode;
SELECT 'readiness' AS metric, COUNT(*) AS n, ROUND(AVG(d.readiness), 2) AS avg, MIN(d.readiness) AS min, MAX(d.readiness) AS max
FROM diagnoses d JOIN interview_sessions s ON s.id = d.session_id WHERE NOT FIND_IN_SET(COALESCE(s.user_id,''), @ex);

-- Improvement: people with 2+ scored interviews on the same track, first vs latest readiness
SELECT 'readiness_change' AS metric, COUNT(*) AS people, ROUND(AVG(last_r - first_r), 2) AS avg_change,
  SUM(last_r > first_r) AS improved, SUM(last_r = first_r) AS same, SUM(last_r < first_r) AS dropped
FROM (
  SELECT who, track_id,
    CAST(SUBSTRING_INDEX(GROUP_CONCAT(readiness ORDER BY at ASC), ',', 1) AS SIGNED) AS first_r,
    CAST(SUBSTRING_INDEX(GROUP_CONCAT(readiness ORDER BY at DESC), ',', 1) AS SIGNED) AS last_r,
    COUNT(*) AS n
  FROM (SELECT COALESCE(s.user_id, s.anon_id) AS who, s.track_id, d.readiness, d.created_at AS at
        FROM diagnoses d JOIN interview_sessions s ON s.id = d.session_id WHERE NOT FIND_IN_SET(COALESCE(s.user_id,''), @ex)) x
  GROUP BY who, track_id HAVING n >= 2
) y;

-- Hands-on work: attempts, average score, and first vs best per person
SELECT 'hands_on' AS metric, COUNT(*) AS attempts, ROUND(AVG(score), 2) AS avg_score FROM attempts WHERE NOT FIND_IN_SET(COALESCE(user_id,''), @ex);
SELECT 'hands_on_change' AS metric, COUNT(*) AS people_with_2plus, ROUND(AVG(best - first_s), 2) AS avg_first_to_best
FROM (
  SELECT COALESCE(user_id, anon_id) AS who, MAX(score) AS best,
    CAST(SUBSTRING_INDEX(GROUP_CONCAT(score ORDER BY created_at ASC), ',', 1) AS SIGNED) AS first_s, COUNT(*) AS n
  FROM attempts WHERE NOT FIND_IN_SET(COALESCE(user_id,''), @ex) GROUP BY who HAVING n >= 2
) z;

-- Student feedback (on reports)
SELECT 'feedback' AS metric, COUNT(*) AS n, ROUND(AVG(useful), 2) AS avg_useful_of_5,
  SUM(gap_right = 'yes') AS gap_right_yes, SUM(gap_right = 'partly') AS gap_right_partly, SUM(gap_right = 'no') AS gap_right_no,
  ROUND(100 * (SUM(recommend >= 9) - SUM(recommend <= 6)) / NULLIF(COUNT(*), 0)) AS nps
FROM feedback WHERE NOT FIND_IN_SET(COALESCE(user_id,''), @ex);
SELECT 'feedback_best' AS metric, best, COUNT(*) AS n FROM feedback WHERE best IS NOT NULL AND NOT FIND_IN_SET(COALESCE(user_id,''), @ex) GROUP BY best ORDER BY n DESC;
SELECT 'feedback_comments' AS metric, LEFT(REPLACE(comment, '\n', ' '), 300) AS comment FROM feedback WHERE comment IS NOT NULL AND comment <> '' AND NOT FIND_IN_SET(COALESCE(user_id,''), @ex) ORDER BY created_at DESC LIMIT 15;

-- Mentors
SELECT 'mentors' AS metric, COUNT(*) AS profiles, SUM(approved_at IS NOT NULL) AS approved FROM mentor_profiles;
SELECT 'mentor_requests' AS metric, status, COUNT(*) AS n FROM connection_requests GROUP BY status;

-- Personalization and sharing
SELECT 'personalization' AS metric,
  (SELECT COUNT(*) FROM resumes WHERE NOT FIND_IN_SET(user_id, @ex)) AS resumes,
  (SELECT COUNT(*) FROM job_targets WHERE NOT FIND_IN_SET(user_id, @ex)) AS job_postings,
  (SELECT COUNT(*) FROM interview_sessions WHERE JSON_EXTRACT(settings, '$.jobId') IS NOT NULL AND NOT FIND_IN_SET(COALESCE(user_id,''), @ex)) AS job_interviews,
  (SELECT COUNT(*) FROM share_cards WHERE NOT FIND_IN_SET(user_id, @ex)) AS share_cards,
  (SELECT COALESCE(SUM(views), 0) FROM share_cards WHERE NOT FIND_IN_SET(user_id, @ex)) AS share_views;
