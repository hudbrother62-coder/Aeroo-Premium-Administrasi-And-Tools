-- Additive indexes for class, progress and completeness queries. No data writes.
CREATE INDEX IF NOT EXISTS simpul_report_attendance_class_event_idx ON public.attendance_records(class_id_snapshot,event_id);
CREATE INDEX IF NOT EXISTS simpul_report_progress_participant_journal_idx ON public.journal_progress(participant_key,journal_id);
CREATE INDEX IF NOT EXISTS simpul_report_unmarked_created_idx ON public.attendance_records(created_at DESC,event_id) WHERE status IS NULL;
CREATE INDEX IF NOT EXISTS simpul_report_membership_class_member_idx ON public.member_memberships(class_id,member_id);

