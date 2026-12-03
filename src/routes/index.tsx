import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useCurrentWeek } from "../ui/logic/queries";
import { WeekLoading } from "../ui/components/WeekPage";
import { ApiErrorNotice } from "../ui/components/states";

// "/" is always this week: ask the server which week that is (UTC), then show its page.
export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const current = useCurrentWeek();
  useEffect(() => {
    if (current.data)
      void navigate({ to: "/week/$date", params: { date: current.data }, replace: true });
  }, [current.data, navigate]);
  if (current.error) {
    return (
      <ApiErrorNotice
        error={current.error}
        onRetry={() => void current.refetch()}
        what="find this week"
      />
    );
  }
  return <WeekLoading />;
}
