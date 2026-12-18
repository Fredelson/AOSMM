/** Local template generator: no AI model, network or image analysis. */
export function generateMockCaption({ instructions, tone, length, hashtags, emojis, variant, companyName = "Alpha Omega Travel & Tourism" }) {
    const subject = instructions.trim();
    if (!subject) throw new Error("Enter a topic or instructions first.");
    const openings = {
        promotional: ["Discover your next adventure!", "Make your next journey unforgettable!"],
        professional: ["Explore your travel options with us.", "Plan your next journey with confidence."],
        friendly: ["Ready for a new adventure?", "Where would you love to go next?"],
        engaging: ["Your next adventure awaits!", "Imagine your next getaway!"],
        luxury: ["Discover an exceptional travel experience.", "Explore your next elegant escape."],
        informative: ["Explore the details of your next trip.", "Here is a travel option to consider."]
    };
    // Rotate deterministic alternatives when regenerating.
    const index = variant % 2;
    const lines = [`${emojis ? "✈️ " : ""}${openings[tone][index]}`, subject];
    if (length !== "short") lines.push(`Contact ${companyName} to explore your options and learn more.`);
    if (length === "long") lines.push("Share your travel preferences with our team and start planning your next experience.");
    lines.push(index ? "Get in touch to learn more." : "Contact us today!");
    if (hashtags) lines.push("#AlphaOmegaTourism #TravelAndTourism #DubaiTravel");
    return lines.join("\n\n");
}
