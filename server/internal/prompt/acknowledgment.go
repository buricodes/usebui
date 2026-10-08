package prompt

const AcknowledgmentPromptVersion = "v3"

const AcknowledgmentSkipSentinel = "SKIP"

var AcknowledgmentSystemInstruction = text("acknowledgment.md", "AcknowledgmentSkipSentinel", AcknowledgmentSkipSentinel)
