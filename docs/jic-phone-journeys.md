# JIC phone journey checks

Use a signed-out phone on the reviewed build. Start at the homepage, without explaining where to tap. Repeat at 320px with text enlarged: vertical scrolling is fine, horizontal overflow and hidden actions are not.

| Task                              | What a visitor should be able to do                                                                                                                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Find Friday prayer times          | Open **Prayer times**, then **Friday times**. The heading and published Jamaat times are reachable directly; an unpublished timetable says so rather than showing guessed times.                                                 |
| Enquire about a class             | Pick a named class and check that the enquiry names the right programme. Go back from review, confirm the answers are still present, then review again.                                                                          |
| Fund a space                      | Find a space on the plan or in **Space list**. The selected number and **Continue** should be visible from the hall. Continue to the amount without losing the selection. Use the general giving link if you don't want a space. |
| Open a Fajr invite                | Open `/fajr-club/invite` without an account. Check the event date and prayer time are clear up front, including a clear alternative when no next date/time is published.                                                         |
| Check a booking or giving receipt | Review the date or amount before submitting on an isolated test backend. A received request is not a confirmed booking, and an enquiry or bank instruction is not confirmation of payment.                                       |

Use synthetic details for any test write, and only on a verified separate staging backend. Check link-preview HTML and the poster image first; these checks do not prove a cached WhatsApp preview has refreshed. No test messages or live submissions are needed.
