/**
 * AOSMM - Publishing Timeline Sample Data
 *
 * Temporary frontend data for displaying
 * today's publishing activities.
 *
 * Backend integration will be implemented later.
 */

export const timelineData = [
  {
    id: 1,
    time: "9:00 AM",
    title: "Content prepared",
    status: "Completed",
    platforms: [],
    image: null,
  },
  {
    id: 2,
    time: "2:00 PM",
    title: "Dubai Marina Experience",
    status: "Scheduled",
    platforms: ["TikTok", "WhatsApp"],
    image: "/images/flyers/sample (4).jpg",
  },
  {
    id: 3,
    time: "5:00 PM",
    title: "Thailand Travel Tips",
    status: "Pending",
    platforms: [],
    image: null,
  },
  {
    id: 4,
    time: "7:00 PM",
    title: "Vietnam Highlights",
    status: "Pending",
    platforms: [],
    image: null,
  },
];

export default timelineData;