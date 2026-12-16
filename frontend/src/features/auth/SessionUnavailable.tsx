"use client";
import { useRouter } from "next/navigation";
import AppButton from "../../components/ui/AppButton";

export default function SessionUnavailable() {
  const router = useRouter();
  return (
    <main className="wrap info">
      <h1>Couldn’t check your session</h1>
      <AppButton onPress={() => router.refresh()}>Try again</AppButton>
    </main>
  );
}
