import { Suspense } from "react";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { readDb } from "@/lib/db";
import { emptyProfile } from "@/lib/rules";
import { effectiveSchool } from "@/lib/school-config";
import { requireApproved, schoolOf } from "@/lib/session";

export default async function ProfilePage() {
  const user = await requireApproved();
  const db = await readDb({ userId: user.id });
  const school = effectiveSchool(db, user.schoolId);
  const profile = db.profiles[user.id] ?? emptyProfile(user.name, user.email, schoolOf(user).name);
  return (
    <Suspense>
      <ProfileEditor initial={profile} faculties={school.faculties} departments={school.departments} />
    </Suspense>
  );
}
