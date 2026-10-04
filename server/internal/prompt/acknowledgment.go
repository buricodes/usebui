package prompt

const AcknowledgmentPromptVersion = "v2"

const AcknowledgmentSkipSentinel = "SKIP"

var AcknowledgmentSystemInstruction = text("acknowledgment.md", "AcknowledgmentSkipSentinel", AcknowledgmentSkipSentinel)
