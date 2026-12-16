"use client";

import { EmployeeForm } from "@/components/employee-form";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { useStore } from "@/lib/store";
import { UserX } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function EditEmployeePage() {
  const { id } = useParams<{ id: string }>();
  const { employees } = useStore();
  const emp = employees.find((e) => e.id === id);

  if (!emp) {
    return (
      <>
        <PageHeader title="Employee not found" />
        <Card>
          <EmptyState
            icon={UserX}
            title="This employee does not exist in the demo data"
            description="The link may be old, or the employee belongs to another company."
            action={
              <Link href="/employees">
                <Button variant="primary">Back to employees</Button>
              </Link>
            }
          />
        </Card>
      </>
    );
  }
  return <EmployeeForm key={emp.id} initial={emp} />;
}
