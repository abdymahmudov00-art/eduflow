"use client";

import { useRouter } from "next/navigation";
import AsyncState from "@/components/ui/async-state/AsyncState";
import StatusBadge from "@/components/ui/status-badge/StatusBadge";
import Table from "@/components/ui/table/Table";
import { groupsApi } from "@/lib/api";
import type { Group, Student } from "@/lib/api/types";
import { isNotFound } from "@/lib/errors";
import { formatDate, fullName } from "@/lib/format";
import { useFetch } from "@/lib/hooks/useFetch";
import styles from "./group-students.module.css";

interface GroupStudentsProps {
  group: Group;
}

/** Студенты одной группы: GET /groups/{id}/students. Клик по студенту — его карточка */
const GroupStudents = ({ group }: GroupStudentsProps) => {
  const router = useRouter();
  const { data, loading, error, reload } = useFetch(async () => {
    try {
      return await groupsApi.students(group.id);
    } catch (err) {
      if (isNotFound(err)) throw new Error("Группа не найдена — возможно, её уже удалили");
      throw err;
    }
  });

  const students = [...(data ?? [])].sort((a, b) =>
    a.student_number.localeCompare(b.student_number, "ru", { numeric: true }),
  );

  return (
    <div className={styles.wrap}>
      <dl className={styles.facts}>
        <div>
          <dt>Курс</dt>
          <dd>{group.course_name}</dd>
        </div>
        <div>
          <dt>Ментор</dt>
          <dd>{group.mentor_name || "—"}</dd>
        </div>
        <div>
          <dt>Период</dt>
          <dd>
            {formatDate(group.start_date)} — {group.end_date ? formatDate(group.end_date) : "…"}
          </dd>
        </div>
        <div>
          <dt>Студентов</dt>
          <dd>{data ? students.length : "…"}</dd>
        </div>
      </dl>

      <AsyncState loading={loading} error={error} onRetry={reload}>
        <Table<Student>
          rows={students}
          rowKey={(s) => s.id}
          emptyText="В этой группе пока нет студентов"
          onRowClick={(s) => router.push(`/admin/students/${s.id}`)}
          rowLabel={(s) => `Открыть карточку: ${fullName(s.personal_info)}`}
          columns={[
            { key: "number", header: "Номер", render: (s) => s.student_number },
            { key: "name", header: "ФИО", render: (s) => <strong>{fullName(s.personal_info)}</strong> },
            { key: "phone", header: "Телефон", render: (s) => s.personal_info?.phone ?? "—" },
            {
              key: "profile",
              header: "Анкета",
              render: (s) =>
                s.personal_info ? (
                  <StatusBadge kind="profile" status={s.personal_info.status} />
                ) : (
                  <span className={styles.muted}>нет данных</span>
                ),
            },
          ]}
        />
      </AsyncState>
    </div>
  );
};

export default GroupStudents;
