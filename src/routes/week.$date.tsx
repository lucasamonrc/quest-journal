import { createFileRoute, notFound } from "@tanstack/react-router";
import { isWeekStart } from "../domain/week";
import { WeekLoading, WeekPage } from "../ui/components/WeekPage";
import { ApiErrorNotice } from "../ui/components/states";
import { formatWeekTitle } from "../ui/logic/format";
import { useCurrentWeek } from "../ui/logic/queries";

export const Route = createFileRoute("/week/$date")({
  beforeLoad: ({ params }) => {
    if (!isWeekStart(params.date)) throw notFound();
  },
  head: ({ params }) => ({ meta: [{ title: formatWeekTitle(params.date) }] }),
  component: Week,
});

function Week() {
  const { date } = Route.useParams();
  const current = useCurrentWeek();
  if (current.error) {
    return (
      <ApiErrorNotice
        error={current.error}
        onRetry={() => void current.refetch()}
        what="find this week"
      />
    );
  }
  if (!current.data) return <WeekLoading />;
  return <WeekPage date={date} currentWeek={current.data} />;
}
