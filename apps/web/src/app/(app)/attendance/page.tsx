import { redirect } from "next/navigation";

// Attendance has been removed from the app; old links go to the dashboard.
export default function AttendanceRemoved() {
  redirect("/dashboard");
}
