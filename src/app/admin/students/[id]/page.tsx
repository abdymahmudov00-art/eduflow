"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import GroupHistory from "@/components/page/shared/group-history/GroupHistory";
import InfoList from "@/components/page/shared/info-list/InfoList";
import MonthTimeline from "@/components/page/shared/month-timeline/MonthTimeline";
import ProfileHero from "@/components/page/shared/profile-hero/ProfileHero";
import WeekSchedule from "@/components/page/shared/week-schedule/WeekSchedule";
import AsyncState from "@/components/ui/async-state/AsyncState";
import Badge from "@/components/ui/badge/Badge";
import Card from "@/components/ui/card/Card";
import EmptyState from "@/components/ui/empty-state/EmptyState";
import Icon from "@/components/ui/icon/Icon";
import ProgressBar from "@/components/ui/progress-bar/ProgressBar";
import StatusBadge from "@/components/ui/status-badge/StatusBadge";
import Table from "@/components/ui/table/Table";
import { groupsApi, studentsApi } from "@/lib/api";
import type { ContractWithPayments, Payment, StudentDetail } from "@/lib/api/types";
import { buildContractMonths, isAwaitingReview, paymentPeriods } from "@/lib/contract";
import { isNotFound } from "@/lib/errors";
import { formatDate, formatDateTime, formatMoney, fullNameWithMiddle, toNumber } from "@/lib/format";
import { useFetch } from "@/lib/hooks/useFetch";
import { useStudentPhoto } from "@/lib/hooks/useStudentPhoto";
import { CONTRACT_TYPE_LABELS, paymentMethodLabel } from "@/lib/labels";
import styles from "./student-card.module.css";

/** Карточка студента: /admin/students/{id}. Сюда ведут и общий список, и список группы */
export default function StudentCardPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  return (
    <>
      <Link href="/admin/students" className={styles.back}>
        <Icon name="chevron" size={16} className={styles.backIcon} />
        Все студенты
      </Link>
      {Number.isInteger(id) && id > 0 ? (
        // key: при переходе к другому студенту загружаем заново
        <StudentCard key={id} id={id} />
      ) : (
        <EmptyState
          icon="user"
          title="Студент не найден"
          description="Проверьте ссылку или откройте студента из списка."
        />
      )}
    </>
  );
}

async function loadStudent(id: number) {
  try {
    // Список групп нужен только для названий в истории переводов — без него карточка всё равно откроется
    const [student, groups] = await Promise.all([studentsApi.get(id), groupsApi.list().catch(() => [])]);
    return { student, groups };
  } catch (err) {
    if (isNotFound(err)) throw new Error("Студент не найден — возможно, его удалили");
    throw err;
  }
}

function StudentCard({ id }: { id: number }) {
  const { data, loading, error, reload } = useFetch(() => loadStudent(id));
  const photoUrl = useStudentPhoto(id);

  return (
    <AsyncState loading={loading} error={error} onRetry={reload}>
      {data && (
        <StudentCardBody
          student={data.student}
          groupNames={new Map(data.groups.map((g) => [g.id, g.name]))}
          photoUrl={photoUrl}
        />
      )}
    </AsyncState>
  );
}

interface BodyProps {
  student: StudentDetail;
  groupNames: Map<number, string>;
  photoUrl: string | null;
}

function StudentCardBody({ student, groupNames, photoUrl }: BodyProps) {
  const info = student.personal_info;
  const group = student.group ?? null;
  const contracts = student.contracts ?? [];
  const payments = contracts.flatMap((c) => c.payments ?? []);
  const paidTotal = payments
    .filter((p) => p.status === "confirmed")
    .reduce((sum, p) => sum + toNumber(p.amount), 0);
  const name = info ? fullNameWithMiddle(info) : `Студент ${student.student_number}`;
  // Название текущей группы тоже нужно истории переводов
  const names = new Map(groupNames);
  if (group) names.set(group.id, group.name);

  return (
    <div className={styles.stack}>
      <ProfileHero
        name={name}
        photoUrl={photoUrl}
        subtitle={`№ ${student.student_number} · ${group ? `группа ${group.name}` : "без группы"}`}
        badges={
          <>
            {info ? <StatusBadge kind="profile" status={info.status} /> : <Badge tone="neutral">Анкеты нет</Badge>}
            {group && <Badge tone="info">{group.course_name}</Badge>}
          </>
        }
        stats={[
          { label: "Контрактов", value: contracts.length },
          { label: "Платежей", value: payments.length },
          { label: "Оплачено", value: formatMoney(paidTotal) },
        ]}
      />

      <div className={styles.grid}>
        <Card title="Анкета">
          {info ? (
            <InfoList
              rows={[
                { label: "Телефон", value: info.phone || "—" },
                { label: "Дата рождения", value: formatDate(info.birth_date) },
                { label: "Место рождения", value: info.birth_place || "—" },
                { label: "Адрес проживания", value: info.address || "—" },
                { label: "Прописка", value: info.registration_address || "—" },
              ]}
            />
          ) : (
            <p className={styles.muted}>Студент ещё не заполнил анкету.</p>
          )}
        </Card>

        <Card title="Группа">
          {group ? (
            <div className={styles.groupBody}>
              <InfoList
                rows={[
                  { label: "Группа", value: group.name },
                  { label: "Курс", value: group.course_name },
                  { label: "Ментор", value: group.mentor_name || "—" },
                  {
                    label: "Период",
                    value: `${formatDate(group.start_date)} — ${group.end_date ? formatDate(group.end_date) : "…"}`,
                  },
                ]}
              />
              {(group.schedules ?? []).length > 0 ? (
                <WeekSchedule lessons={group.schedules} />
              ) : (
                <p className={styles.muted}>Расписание группы ещё не составлено.</p>
              )}
            </div>
          ) : (
            <p className={styles.muted}>Студент пока не в группе.</p>
          )}
        </Card>
      </div>

      <Card title="История групп">
        <GroupHistory items={student.group_history ?? []} groupNames={names} />
      </Card>

      {contracts.length === 0 ? (
        <Card title="Контракты">
          <p className={styles.muted}>Контрактов у студента пока нет.</p>
        </Card>
      ) : (
        [...contracts]
          .sort((a, b) => b.start_date.localeCompare(a.start_date) || b.id - a.id)
          .map((contract) => <ContractBlock key={contract.id} contract={contract} />)
      )}
    </div>
  );
}

function ContractBlock({ contract }: { contract: ContractWithPayments }) {
  const payments = [...(contract.payments ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const isCollege = contract.type === "college";
  const months = isCollege ? [] : buildContractMonths(contract, payments);
  const total = toNumber(contract.total_amount);
  const paid = payments
    .filter((p) => p.status === "confirmed")
    .reduce((sum, p) => sum + toNumber(p.amount), 0);
  const onReview = payments.filter(isAwaitingReview).reduce((sum, p) => sum + toNumber(p.amount), 0);
  const remaining = Math.max(total - paid, 0);

  return (
    <Card
      title={`Контракт №${contract.id}`}
      actions={
        <span className={styles.contractTags}>
          <Badge tone="neutral">{CONTRACT_TYPE_LABELS[contract.type] ?? contract.type}</Badge>
          <StatusBadge kind="contract" status={contract.status} />
        </span>
      }
    >
      <div className={styles.contractBody}>
        <p className={styles.muted}>
          С {formatDate(contract.start_date)} · {contract.duration_months} мес. ·{" "}
          {formatMoney(contract.monthly_payment)} в месяц
          {contract.payment_day ? ` · оплата до ${contract.payment_day}-го числа` : ""}
        </p>

        <div className={styles.summary}>
          <div className={styles.sums}>
            <div>
              <span className={styles.sumLabel}>Оплачено</span>
              <strong className={styles.sumPaid}>{formatMoney(paid)}</strong>
            </div>
            <div>
              <span className={styles.sumLabel}>Осталось</span>
              <strong>{formatMoney(remaining)}</strong>
            </div>
            <div>
              <span className={styles.sumLabel}>Сумма контракта</span>
              <strong>{formatMoney(total)}</strong>
            </div>
            {onReview > 0 && (
              <div>
                <span className={styles.sumLabel}>На проверке</span>
                <strong>{formatMoney(onReview)}</strong>
              </div>
            )}
          </div>
          <ProgressBar value={total > 0 ? (paid / total) * 100 : 0} label="Оплачено от суммы контракта" />
        </div>

        {months.length > 0 && <MonthTimeline months={months} />}

        <div>
          <h3 className={styles.subTitle}>Платежи</h3>
          <Table<Payment>
            rows={payments}
            rowKey={(p) => p.id}
            emptyText="Платежей по контракту пока нет"
            columns={[
              { key: "created", header: "Создан", render: (p) => formatDateTime(p.created_at) },
              {
                key: "amount",
                header: "Сумма",
                align: "right",
                render: (p) => <strong>{formatMoney(p.amount)}</strong>,
              },
              {
                key: "for",
                header: "За что",
                render: (p) => {
                  const periods = paymentPeriods(p);
                  if (periods.length === 0) {
                    return <span className={styles.muted}>распределится после подтверждения</span>;
                  }
                  return (
                    <span className={styles.periods}>
                      {periods.map((period) => (
                        <span key={period.label}>
                          {period.label}
                          {period.amount !== null && periods.length > 1 ? ` · ${formatMoney(period.amount)}` : ""}
                        </span>
                      ))}
                    </span>
                  );
                },
              },
              { key: "method", header: "Способ", render: (p) => paymentMethodLabel(p.payment_method) },
              { key: "status", header: "Статус", render: (p) => <StatusBadge kind="payment" status={p.status} /> },
            ]}
          />
        </div>
      </div>
    </Card>
  );
}
