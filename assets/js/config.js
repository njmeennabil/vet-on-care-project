/* =========================================================
   CLINIC DETAILS: edit this file only.
   Every phone link, WhatsApp button, address, email,
   opening-hours row and the map on the page read from here.
   The values below are PLACEHOLDERS. Replace them with the
   clinic's real details before the site goes live.
   ========================================================= */
window.CLINIC = {
  name: "Vet On Care Animal Clinic & Surgery",

  // Shown on the page
  phoneDisplay: "+60 11-2866 8276",   // TEST number: replace with the clinic's
  // Used for the "Call" links: digits with country code, no spaces
  phoneDial: "+601128668276",
  // WhatsApp number: country code + number, digits only, no "+" (e.g. 60123456789)
  whatsapp: "601128668276",

  email: "hello@example.com",

  // Use \n for a line break
  address: "Clinic address line 1\nPostcode, City, State",

  // What Google Maps should search for (name + area works well)
  mapQuery: "Vet On Care Animal Clinic and Surgery",

  // Opening hours. day: 0 = Sunday … 6 = Saturday
  hours: [
    { label: "Monday",    day: 1, time: "9:00 am – 9:00 pm" },
    { label: "Tuesday",   day: 2, time: "9:00 am – 9:00 pm" },
    { label: "Wednesday", day: 3, time: "9:00 am – 9:00 pm" },
    { label: "Thursday",  day: 4, time: "9:00 am – 9:00 pm" },
    { label: "Friday",    day: 5, time: "9:00 am – 9:00 pm" },
    { label: "Saturday",  day: 6, time: "9:00 am – 6:00 pm" },
    { label: "Sunday",    day: 0, time: "10:00 am – 4:00 pm" }
  ],
  // Booking sheet: the Google Apps Script web app URL (ends in /exec), see apps-script/README.md.
  // Leave empty to send bookings by WhatsApp only.
  bookingSheetUrl: "https://script.google.com/macros/s/AKfycbyHwfwMNmVi_MhjFfx1katJYoa2RohiWrQGqTZ_2vJYVkyFjXROXJWJkD53R4T8dCqENg/exec",

  // Chat bubble: address of the AI assistant server, e.g. "https://vet-on-care-ai.up.railway.app".
  // Leave empty until the AI server is live: the bubble then answers hours, services and
  // emergencies itself and sends other questions to WhatsApp.
  chatServer: "",

  hoursNote: "Hours may change on public holidays. Please call ahead."
};
