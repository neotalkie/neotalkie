package com.neotalkie.device;

public final class TurnPhaseTest {
  private static void check(boolean ok, String label) {
    if (!ok) throw new AssertionError(label);
  }

  public static void main(String[] args) {
    // Normal forward progression including repeated web search before synthesis.
    check(TurnPhase.canTransition("", UiContract.T_PHASE_LISTENING), "initial listening");
    check(TurnPhase.canTransition(UiContract.T_PHASE_LISTENING, UiContract.T_PHASE_RECOGNIZING), "listen->recognize");
    check(TurnPhase.canTransition(UiContract.T_PHASE_RECOGNIZING, UiContract.T_PHASE_THINKING), "recognize->think");
    check(TurnPhase.canTransition(UiContract.T_PHASE_THINKING, UiContract.T_PHASE_SEARCHING), "think->search");
    check(TurnPhase.canTransition(UiContract.T_PHASE_SEARCHING, UiContract.T_PHASE_THINKING), "search->think");
    check(TurnPhase.canTransition(UiContract.T_PHASE_THINKING, UiContract.T_PHASE_SYNTHESIZING), "think->synthesize");
    check(TurnPhase.canTransition(UiContract.T_PHASE_SYNTHESIZING, UiContract.T_PHASE_SPEAKING), "synthesize->speak");
    check(TurnPhase.canTransition(UiContract.T_PHASE_SPEAKING, UiContract.T_PHASE_FINISHED), "speak->finish");

    // Once synthesis or speaking starts, late search/thinking/synthesis events must not regress UI.
    check(!TurnPhase.canTransition(UiContract.T_PHASE_SYNTHESIZING, UiContract.T_PHASE_SEARCHING), "no synth->search");
    check(!TurnPhase.canTransition(UiContract.T_PHASE_SYNTHESIZING, UiContract.T_PHASE_THINKING), "no synth->think");
    check(!TurnPhase.canTransition(UiContract.T_PHASE_SPEAKING, UiContract.T_PHASE_SEARCHING), "no speak->search");
    check(!TurnPhase.canTransition(UiContract.T_PHASE_SPEAKING, UiContract.T_PHASE_THINKING), "no speak->think");
    check(!TurnPhase.canTransition(UiContract.T_PHASE_SPEAKING, UiContract.T_PHASE_SYNTHESIZING), "no speak->synth");

    // Fast PTT release must not regress from recognizing back to listening.
    check(!TurnPhase.canTransition(UiContract.T_PHASE_RECOGNIZING, UiContract.T_PHASE_LISTENING), "no recognize->listen");

    // Terminal failure/completion states are always allowed.
    check(TurnPhase.canTransition(UiContract.T_PHASE_SPEAKING, UiContract.T_PHASE_ERROR), "speak->error");
    check(TurnPhase.canTransition(UiContract.T_PHASE_RECOGNIZING, UiContract.T_PHASE_TOOSHORT), "recognize->tooShort");
    check(TurnPhase.canTransition(UiContract.T_PHASE_RECOGNIZING, UiContract.T_PHASE_NOSPEECH), "recognize->nospeech");

    System.out.println("Turn phase monotonic transition checks passed");
  }
}
