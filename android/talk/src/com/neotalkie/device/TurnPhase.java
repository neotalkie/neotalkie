package com.neotalkie.device;

/** Monotonic phase guard for a single active turn so late or repeated search/synthesis events never regress playback UI. */
final class TurnPhase {
  private TurnPhase() {}

  static int rank(String state) {
    if (state == null) return 0;
    if (state.equals(UiContract.T_PHASE_LISTENING) || state.equals(UiContract.T_PHASE_RECORDCHECK)) return 1;
    if (state.equals(UiContract.T_PHASE_RECOGNIZING)) return 2;
    if (state.equals(UiContract.T_PHASE_THINKING) || state.equals(UiContract.T_PHASE_SEARCHING)) return 3;
    if (state.equals(UiContract.T_PHASE_SYNTHESIZING)) return 4;
    if (state.equals(UiContract.T_PHASE_SPEAKING) || state.equals(UiContract.T_PHASE_PLAYBACKCHECK)) return 5;
    if (state.equals(UiContract.T_PHASE_FINISHED)
        || state.equals(UiContract.T_PHASE_ERROR)
        || state.equals(UiContract.T_PHASE_NOSPEECH)
        || state.equals(UiContract.T_PHASE_TOOSHORT)
        || state.equals(UiContract.T_PHASE_CHECKDONE)
        || state.equals(UiContract.T_PHASE_CHECKFAILED)) return 6;
    return 0;
  }

  static boolean canTransition(String current, String next) {
    int currentRank = rank(current);
    int nextRank = rank(next);
    if (currentRank == 0 || nextRank == 0) return true;
    return nextRank >= currentRank;
  }
}
