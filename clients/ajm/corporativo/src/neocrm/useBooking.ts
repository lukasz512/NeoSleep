import { computed, ref, type Ref } from "vue";
import { bookDemo, groupByDay, loadSlots, problemOf, type DayOfSlots, type Slot, type SubmitProblem } from "./booking";

/** State of the demo booking on the page (CORE-627). Nothing is requested until show() is called. */
export function useBooking(locale: string, brief: Ref<readonly string[]>) {
  const open = ref(false);
  const status = ref<"idle" | "loading" | "error" | "done">("idle");
  const days = ref<DayOfSlots[]>([]);
  const dayKey = ref("");
  const picked = ref<Slot | null>(null);
  const name = ref("");
  const email = ref("");
  const company = ref("");
  const sending = ref(false);
  const problem = ref<SubmitProblem | null>(null);
  const meetLink = ref<string | undefined>();

  const daySlots = computed(() => days.value.find((d) => d.key === dayKey.value)?.slots ?? []);

  async function show() {
    open.value = true;
    status.value = "loading";
    try {
      days.value = groupByDay(await loadSlots(), locale);
      dayKey.value = days.value[0]?.key ?? "";
      status.value = "idle";
    } catch {
      status.value = "error";
    }
  }

  function pickDay(key: string) {
    dayKey.value = key;
    picked.value = null;
  }

  async function submit() {
    if (!picked.value || sending.value) return;
    sending.value = true;
    problem.value = null;
    try {
      const result = await bookDemo({ slot: picked.value, name: name.value, email: email.value, company: company.value, lang: locale, brief: brief.value });
      meetLink.value = result.meetLink;
      status.value = "done";
    } catch (err) {
      // keep the form and what was typed; only the slot load has its own error view
      problem.value = problemOf(err);
      if (problem.value === "taken") {
        // someone else took the slot: refresh the free ones and let the visitor pick again
        picked.value = null;
        try {
          days.value = groupByDay(await loadSlots(), locale);
          dayKey.value = days.value.find((d) => d.key === dayKey.value)?.key ?? days.value[0]?.key ?? "";
        } catch {
          /* the message stays; the old list remains */
        }
      }
    } finally {
      sending.value = false;
    }
  }

  return { open, status, days, dayKey, daySlots, picked, name, email, company, sending, problem, meetLink, show, pickDay, submit };
}
