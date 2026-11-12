"use client";

import { useActionState } from "react";
import { Button, Field, TextArea } from "@/components/ui";
import {
  saveFacultyProfile,
  saveMentorAvailability,
  saveMentorExpertise,
  saveMentorProfile,
  type FormState,
} from "@/lib/profiles/actions";

function Errors({ state }: { state: FormState }) {
  return state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null;
}

export function MentorProfileForm() {
  const [state, action, pending] = useActionState(saveMentorProfile, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="t-label">How are you connected to Penn State?</legend>
        {[
          ["alum", "Penn State alum"],
          ["faculty", "Penn State faculty or staff"],
          ["volunteer", "Industry volunteer"],
        ].map(([v, l]) => (
          <label key={v} className="flex items-center gap-3 rounded-xl border border-rule px-4 py-3">
            <input type="radio" name="kind" value={v} required defaultChecked={v === "alum"} />
            <span className="t-body">{l}</span>
          </label>
        ))}
      </fieldset>
      <Field label="Job title" name="title" required maxLength={120} placeholder="SOC Analyst II" />
      <Field label="Company" name="company" required maxLength={120} />
      <Field label="Penn State program (optional)" name="psuProgram" maxLength={160} placeholder="B.S. Cybersecurity Analytics and Operations" />
      <Field label="Graduation year (optional)" name="gradYear" inputMode="numeric" maxLength={4} />
      <Field label="LinkedIn (optional)" name="linkedinUrl" type="url" placeholder="https://www.linkedin.com/in/…" />
      <TextArea label="A line about you (optional)" name="bio" rows={3} maxLength={600} />
      <Errors state={state} />
      <Button type="submit" disabled={pending}>Continue</Button>
    </form>
  );
}

export function ExpertiseForm({ tracks }: { tracks: { id: string; name: string; gaps: { key: string; name: string }[] }[] }) {
  const [state, action, pending] = useActionState(saveMentorExpertise, undefined);
  return (
    <form action={action} className="flex flex-col gap-6">
      {tracks.map((t) => (
        <fieldset key={t.id}>
          <legend className="t-label">{t.name}</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {t.gaps.map((g) => (
              <label key={g.key} className="cursor-pointer">
                <input type="checkbox" name="expertise" value={`${t.id}:${g.key}`} className="peer sr-only" />
                <span className="inline-block rounded-full border border-rule px-4 py-2 t-small peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                  {g.name}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Errors state={state} />
      <Button type="submit" disabled={pending}>Continue</Button>
    </form>
  );
}

export function AvailabilityForm() {
  const [state, action, pending] = useActionState(saveMentorAvailability, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      {[
        [1, "1 student a month", "Light"],
        [2, "2 students a month", "Most mentors pick this"],
        [4, "4 students a month", "Generous"],
      ].map(([v, l, s]) => (
        <label key={v} className="flex items-center gap-4 rounded-2xl border border-rule px-5 py-4 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
          <input type="radio" name="cap" value={v} required defaultChecked={v === 2} />
          <span>
            <span className="block t-card !text-base">{l}</span>
            <span className="block t-meta">{s}</span>
          </span>
        </label>
      ))}
      <Errors state={state} />
      <Button type="submit" disabled={pending} className="mt-3">Continue</Button>
    </form>
  );
}

export function FacultyForm() {
  const [state, action, pending] = useActionState(saveFacultyProfile, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Department" name="department" required maxLength={160} placeholder="College of IST" />
      <Field label="Courses you teach (comma separated, optional)" name="courses" maxLength={400} placeholder="CYBER 262, IST 220" />
      <Errors state={state} />
      <Button type="submit" disabled={pending}>Continue</Button>
    </form>
  );
}
