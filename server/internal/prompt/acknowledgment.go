package prompt

const AcknowledgmentPromptVersion = "v5"

const AcknowledgmentSkipSentinel = "SKIP"

var AcknowledgmentSystemInstruction = text("acknowledgment.md", "AcknowledgmentSkipSentinel", AcknowledgmentSkipSentinel)
