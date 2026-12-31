function speak(text: string): void {
  if (typeof window.speechSynthesis === 'undefined') {
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  window.speechSynthesis.speak(utterance);
}

export function playPronunciation(text: string, audioUrl?: string): void {
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    void audio.play().catch((): void => {
      speak(text);
    });
    return;
  }
  speak(text);
}
