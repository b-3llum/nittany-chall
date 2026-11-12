import type { Metadata } from "next";
import { getViewer } from "@/lib/identity";
import { FacultyHome } from "./faculty";
import { MentorHome } from "./mentor";
import { StudentHome } from "./student";

export const metadata: Metadata = { title: "Overview" };

export default async function Home() {
  const viewer = await getViewer();
  const role = viewer.user?.role ?? "student";
  if (role === "mentor") return <MentorHome viewer={viewer} />;
  if (role === "faculty") return <FacultyHome />;
  return <StudentHome viewer={viewer} />;
}
