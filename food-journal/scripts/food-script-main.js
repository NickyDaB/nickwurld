/* Food Journal - database/API version */

// # VARIABLES - ==============================================

// ========================================
// Configuration
// ========================================
const API_BASE = "api";

// ========================================
// Application State
// ========================================
let currentUser = null;
let editingMealId = null;
let entries = [];

// Temporary daily goals.
// Eventually these can come from the database/user settings.
const dailyGoals = {
  protein: 6,
  veggies: 6,
  carbs: 6,
  fats: 6
};

// ========================================
// Cached DOM Elements
// ========================================
let mealForm;
let mealFormTitle;
let mealEntries;
let mealPhotoInput;
let mealPhotoField;
let userButtons;
let userLoginSection;
let journalSection;
let journalTitle;
let activeUserLabel;
let switchUserButton;
let saveMealButton;
let uploadStatus;
//forms and overlays
let openMealFormButton;
let closeMealFormButton;
let mealFormOverlay;
let loginForm;
let usernameInput;
let loginStatus;

// # FUNCTIONS - ==============================================
// functions are in alphabetical order (except for indexInit() - which we place as a sticky top function)


// Function to run to set up page
// run when we get "in it" lol
// aka - initialize
// Cache DOM elements, attach event listeners, and load selectable users. etc etc
function indexInit() {
  mealForm = document.getElementById("mealForm");
  mealFormTitle = document.getElementById("mealFormTitle");
  mealEntries = document.getElementById("mealEntries");
  mealPhotoInput = document.getElementById("mealPhoto");
  mealPhotoField = document.getElementById("mealPhotoField");
  userLoginSection = document.getElementById("userLoginSection");
  journalSection = document.getElementById("journalSection");
  journalTitle = document.getElementById("journalTitle");
  activeUserLabel = document.getElementById("activeUserLabel");
  switchUserButton = document.getElementById("switchUserButton");
  saveMealButton = document.getElementById("saveMealButton");
  uploadStatus = document.getElementById("uploadStatus");
  //forms and overlays
  openMealFormButton = document.getElementById("openMealFormButton");
  closeMealFormButton = document.getElementById("closeMealFormButton");
  mealFormOverlay = document.getElementById("mealFormOverlay");
  loginForm = document.getElementById("loginForm");
  usernameInput = document.getElementById("usernameInput");
  loginStatus = document.getElementById("loginStatus");

  setUpListeners();

  //set up initial display an UI
  updateUserGoalStats();
}

// Shared wrapper for API requests.
// Converts JSON responses and throws useful errors for failed requests.
async function apiFetch(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data && data.error ? data.error : "Something went wrong.";
    throw new Error(message);
  }

  return data;
}

function calculateTodayTotals() {

  const totals = {
    protein: 0,
    veggies: 0,
    carbs: 0,
    fats: 0
  };

  const timezone = currentUser?.timezone || "UTC";

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: timezone
  });

  entries.forEach((entry) => {

    const mealDate = new Date(entry.created_at).toLocaleDateString("en-CA", {
      timeZone: timezone
    });

    if (mealDate === today) {
      totals.protein += Number(entry.protein);
      totals.veggies += Number(entry.veggies);
      totals.carbs += Number(entry.carbs);
      totals.fats += Number(entry.fats);
    }

  });

  return totals;
}

function calculateWeeklyTotals() {
  const timezone = currentUser?.timezone || "UTC";

  const weekdays = [
    "sunday", "monday", "tuesday", "wednesday",
    "thursday", "friday", "saturday"
  ];

  const totals = {};

  // Find today's calendar date in the user's timezone.
  const todayString = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const [year, month, day] = todayString.split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));

  // Find Monday of the current week.
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const monday = new Date(today);
  monday.setUTCDate(today.getUTCDate() - daysSinceMonday);

  // Initialize seven days with zero totals.
  for (let i = 0; i < 7; i++) {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + i);

    const weekday = weekdays[date.getUTCDay()];
    const dateKey = date.toISOString().slice(0, 10);

    totals[dateKey] = {
      weekday,
      mealCount: 0,
      protein: 0,
      veggies: 0,
      carbs: 0,
      fats: 0
    };
  }

  // Add each meal to its corresponding calendar day.
  entries.forEach((entry) => {
    const mealDate = new Date(entry.created_at);

    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(mealDate);

    const getPart = (type) =>
      parts.find((part) => part.type === type).value;

    const dateKey =
      `${getPart("year")}-${getPart("month")}-${getPart("day")}`;

    if (totals[dateKey]) {
      totals[dateKey].mealCount++;

      totals[dateKey].protein += Number(entry.protein);
      totals[dateKey].veggies += Number(entry.veggies);
      totals[dateKey].carbs += Number(entry.carbs);
      totals[dateKey].fats += Number(entry.fats);
    }
  });

  return totals;
}

async function createMeal(){
  const photoInput = document.getElementById("mealPhoto");
  const file = photoInput.files[0];

  if (!file) {
    alert("Please choose a meal photo.");
    return;
  }

  const formData = new FormData();
  formData.append("user_id", currentUser.id);
  formData.append("photo", file);
  formData.append("notes", document.getElementById("mealNotes").value);
  formData.append("protein", document.getElementById("protein").value || 0);
  formData.append("veggies", document.getElementById("veggies").value || 0);
  formData.append("carbs", document.getElementById("carbs").value || 0);
  formData.append("fats", document.getElementById("fats").value || 0);

  saveMealButton.disabled = true;
  saveMealButton.textContent = "Uploading Meal...";
  setUploadStatus("Uploading entry...");

  try {
    await apiFetch(`${API_BASE}/meals.php`, {
      method: "POST",
      body: formData
    });

    mealForm.reset();
    resetNumberFields();
    await loadEntries();
    setUploadStatus("Meal uploaded successfully!");

    setTimeout(() => {
      closeMealForm();
    }, 1000);
  } catch (error) {
    setUploadStatus(`Could not save meal: ${error.message}`, true);
  } finally {
    saveMealButton.disabled = false;
    saveMealButton.textContent = "Save Meal";
  }
}

function closeMealForm() {
  //clear the "editing" state
  editingMealId = null;

  mealFormOverlay.hidden = true;
  mealForm.reset();
  resetNumberFields();
  setUploadStatus("");
}

// Delete a meal from the database and refresh the meal list.
async function deleteMeal(entryId) {
  if (!confirm("Delete this meal?")) return;

  try {
    await apiFetch(`${API_BASE}/meals.php?id=${entryId}`, {
      method: "DELETE"
    });

    await loadEntries();
  } catch (error) {
    alert(`Could not delete meal: ${error.message}`);
  }
}

function editMeal(entryId) {
  
  const meal = entries.find((entry) => Number(entry.id) === Number(entryId));

  if (!meal) {
    console.error("Could not find meal:", entryId);
    return;
  }

  editingMealId = Number(entryId);

  //gather existing information
  document.getElementById("mealNotes").value = meal.notes;
  document.getElementById("protein").value = meal.protein;
  document.getElementById("veggies").value = meal.veggies;
  document.getElementById("carbs").value = meal.carbs;
  document.getElementById("fats").value = meal.fats;

  // UI - context update
  // don't require the photo for an update
  mealPhotoField.hidden = true;
  mealPhotoInput.required = false;
  //For more user friendly information
  mealFormTitle.textContent = "Edit Meal";
  saveMealButton.textContent = "Save Changes";

  showMealForm();
}

// Escape user-entered text before inserting it into card HTML.
function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function evaluateDay(recorded, goals) {
  const macros = ["protein", "veggies", "carbs", "fats"];

  const penaltyPoints = {
    ideal: 0,
    acceptable: 0,
    close: 1,
    significantly_off: 2
  };

  let totalPenalty = 0;

  // Evaluate each macro and accumulate penalty points.
  macros.forEach((macro) => {
    const evaluation = evaluateMacro(
      macro,
      recorded[macro],
      goals[macro]
    );

    totalPenalty += penaltyPoints[evaluation.status];
  });

  // Determine the overall daily mood.
  let mood;

  if (totalPenalty === 0) {
    mood = "happy";
  } else if (totalPenalty <= 3) {
    mood = "meh";
  } else {
    mood = "sad";
  }

  return {
    totalPenalty,
    mood
  };
}

function evaluateMacro(macro, recorded, goal) {
  const difference = recorded - goal;

  // Protein and veggies favor slight overages.
  // Carbs and fats favor slight shortages.
  const preferOver = macro === "protein" || macro === "veggies";

  let status;
  let message;

  if (difference === 0) {
    status = "ideal";
    message = "Hit target exactly!";
  } else if (Math.abs(difference) >= 3) {
    status = "significantly_off";
    message = `Missed target by ${Math.abs(difference)} (significant).`;
  } else if (
    (preferOver && difference > 0) ||
    (!preferOver && difference < 0)
  ) {
    status = "acceptable";
    message = difference > 0
      ? `Over target by ${difference} (acceptable).`
      : `Under target by ${Math.abs(difference)} (acceptable).`;
  } else {
    status = "close";
    message = difference > 0
      ? `Over target by ${difference}.`
      : `Under target by ${Math.abs(difference)}.`;
  }

  return {
    difference,
    status,
    message
  };
}

// Convert a UTC meal timestamp into the active user's timezone.
function formatMealDate(utcTimestamp) {
  if (!utcTimestamp) {
    return "Unknown date";
  }

  const timezone = currentUser?.timezone || "UTC";

  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(utcTimestamp));
}

//find all the meals from today's date
//used to display info on index page
function getTodaysEntries() {
  const timezone = currentUser?.timezone || "UTC";

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: timezone
  });

  return entries.filter((entry) => {
    const mealDate = new Date(entry.created_at).toLocaleDateString("en-CA", {
      timeZone: timezone
    });

    return mealDate === today;
  });
}

// Load meals for the active user.
// cacheBust prevents the browser from reusing stale API responses.
async function loadEntries() {
  if (!currentUser) return;

  setStatus("Loading meals...");

  try {
    const url = `${API_BASE}/meals.php?user_id=${currentUser.id}`;

    console.debug("Loading meals from:", url);

    entries = await apiFetch(url);

    console.debug("Entries returned from API:", entries);
    console.debug("Is entries an array?", Array.isArray(entries));

    //temp goal stuff
    const todayTotals = calculateTodayTotals();

    console.debug("Daily Goals:", dailyGoals);
    console.debug("Today's Totals:", todayTotals);

    //update display
    //Top area 
    document.getElementById("dailyProteinGoal").textContent = dailyGoals.protein;
    //day stats area
    // Protein
    document.getElementById("dailyProteinTotal").textContent = todayTotals.protein;
    document.getElementById("dailyProteinTarget").textContent = dailyGoals.protein;
    // Veggies
    document.getElementById("dailyVeggiesTotal").textContent = todayTotals.veggies;
    document.getElementById("dailyVeggiesTarget").textContent = dailyGoals.veggies;
    // Carbs
    document.getElementById("dailyCarbsTotal").textContent = todayTotals.carbs;
    document.getElementById("dailyCarbsTarget").textContent = dailyGoals.carbs;
    // Fats
    document.getElementById("dailyFatsTotal").textContent = todayTotals.fats;
    document.getElementById("dailyFatsTarget").textContent = dailyGoals.fats;

    const proteinStatus = document.getElementById("dailyProteinStatus");

    if(todayTotals.protein >= dailyGoals.protein)
    {
      console.debug("daily protein goal met!");
      proteinStatus.textContent = "Daily protein goal met!";
    }else if(todayTotals.protein < dailyGoals.protein){
      console.debug("daily protein goals not yet met today. Eat more protein!");
      proteinStatus.textContent = "Daily protein goal not yet met. Eat more protein!";
    }else{
      console.debug("I have no idea how we got here. This condition should not have been met! :P");
    }


    //TODO : Eventually move all this "rendering" to another helper function. 
    // logically it doesn't belong in this function called "load entries"
    renderEntries();
    renderTodaysEntries();
    renderWeeklyDates();
    renderWeeklyTotals();
  } catch (error) {
    console.error("loadEntries failed:", error);
    setStatus(`Could not load meals: ${error.message}`, true);
  }
}

// Login and show journal
async function loadJournal(event)
{
  event.preventDefault();

  const username = usernameInput.value.trim();

  if(!username)
  {
    loginStatus.textContent = "Please enter a username.";
    return;
  }

  loginStatus.textContent = "Loading journal...";

  try
  {
    const user = await apiFetch(
      `${API_BASE}/users.php?username=${encodeURIComponent(username)}`
    );

    loginStatus.textContent = "";

    await selectUser(user);
  }
  catch (error)
  {
    loginStatus.textContent = error.message;
  }
}

// Upload a new meal entry, then refresh the meal list.
async function logEntry(event) {
  event.preventDefault();

  if (!currentUser) {
    alert("Please choose a user first.");
    return;
  }

  if (editingMealId === null) {
    await createMeal();
  } else {
    await updateMeal(editingMealId);
  }

  
}

function openMealForm() {
  //Before opening the form - update and set some data
  editingMealId = null;
  //UI related
  mealFormTitle.textContent = "New Meal Entry";
  saveMealButton.textContent = "Save Meal";

  //Have UI require the photo for an new meal
  mealPhotoField.hidden = false;
  mealPhotoInput.required = true;

  //Show the form
  mealForm.reset();
  resetNumberFields();

  showMealForm();
}

// Render the in-memory entries array as meal cards.
function renderEntries() {
  mealEntries.innerHTML = "";

  if (entries.length === 0) {
    mealEntries.innerHTML = `<p class="empty-message">No meals saved yet.</p>`;
    return;
  }

  // Debug logs
  // TODO: Review and remove? - 06/05/26
  // console.log("Entries: " + entries.length);

  entries.forEach((entry) => {

    const card = document.createElement("article");
    card.className = "meal-card";

    card.innerHTML = `
      <div class="meal-title-area">
        <h3 class="meal-title">Entry X</h3>
      </div>

      <img src="${entry.photo_path}" alt="Meal photo">

      <div class="meal-card-content">
        <div class="meal-date">
          ${formatMealDate(entry.created_at)}
        </div>

        <div>
          <h4>Macros</h4>
          <div class="meal-stats">
            <span><strong>Protein:</strong> ${entry.protein}</span>
            <span><strong>Veggies:</strong> ${entry.veggies}</span>
            <span><strong>Carbs:</strong> ${entry.carbs}</span>
            <span><strong>Fats:</strong> ${entry.fats}</span>
          </div>
        </div>

        <div class="meal-notes-area">
          <h4>Notes</h4>
          <p class="meal-notes">${escapeHtml(entry.notes)}</p>
        </div>

        <button class="edit-button" data-id="${entry.id}">Edit</button>
        <button class="delete-button" data-id="${entry.id}">Delete</button>
      </div>
    `;

    mealEntries.appendChild(card);
  });
}

/*
This function:
- Gets only today's meals.
- Clears the previous display.
- Handles the case where no meals have been logged.
- Displays each meal's macros and database ID.
*/
function renderTodaysEntries() {
  const todaysEntries = getTodaysEntries();
  const todaysList = document.getElementById("mealsLoggedToday");

  todaysList.innerHTML = "";

  if (todaysEntries.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No meals logged today.";
    todaysList.appendChild(item);
    return;
  }

  //We're using todaysEntries.length - index (aka - index + 1) for the meal's display number, 
  // so gaps in database IDs won't affect the numbering. 
  // for example if an entry gets deleted or edited
  //leaving out the Auto Summary for now. That's a future feature involving meal evaluation rules.
  todaysEntries.forEach((entry, index) => {
    const item = document.createElement("li");

    item.textContent =
      `Meal ${todaysEntries.length - index} - ID: ${entry.id} - ` +
      `${entry.protein}P, ${entry.veggies}V, ` +
      `${entry.carbs}C, ${entry.fats}F ` +
      `- Auto Summary: [INSERT AUTO SUMMARY HERE]`;

    todaysList.appendChild(item);
  });
}

function renderWeeklyDates() {
  const timezone = currentUser?.timezone || "UTC";

  const todayString = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  // Construct a calendar date without depending on the browser's timezone.
  const [year, month, day] = todayString.split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));

  // Convert JavaScript's Sunday=0 convention into Monday=0.
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;

  const monday = new Date(today);
  monday.setUTCDate(today.getUTCDate() - daysSinceMonday);

  const weekdays = [
    "monday", "tuesday", "wednesday", "thursday",
    "friday", "saturday", "sunday"
  ];

  weekdays.forEach((weekday, index) => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + index);

    let formattedDate = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "long",
      day: "numeric",
      year: "numeric"
    }).format(date);

    // Identify the current day of the week.
    if (date.getTime() === today.getTime()) {
      formattedDate += ": TODAY - IN PROGRESS";
    }

    document.getElementById(
      `weekly_stats_date_${weekday}`
    ).textContent = formattedDate;
  });
}

function renderWeeklyTotals() {
  const weeklyTotals = calculateWeeklyTotals();

  const timezone = currentUser?.timezone || "UTC";

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: timezone
  });

  // Account for the existing HTML naming conventions.
  const infoSuffixes = {
    protein: "protein",
    veggies: "veggie",
    carbs: "carb",
    fats: "fats"
  };

  Object.entries(weeklyTotals).forEach(([dateKey, day]) => {
    const weekday = day.weekday;

    // Find the day's macro breakdown list.
    const macroListElement = document.getElementById(
      `weekly_stats_macro_list_${weekday}`
    );

    // Hide macro breakdowns for future days.
    macroListElement.hidden = dateKey > today;

    // TODO: Consider also hiding macro breakdowns for
    // previous days without logged meals to reduce visual clutter.
    // Revisit when retroactive meal entry is implemented.

    // Find the overall daily mood element.
    const moodElement = document.getElementById(
      `weekly_stats_day_mood_${weekday}`
    );

    // Determine the overall daily mood.
    if (dateKey > today) {
      moodElement.textContent = "TBD";
    } else if (dateKey === today) {
      moodElement.textContent = "In Progress";
    } else if (day.mealCount === 0) {
      moodElement.textContent = "No Data";
    } else {
      const evaluation = evaluateDay(day, dailyGoals);

      moodElement.textContent = evaluation.mood.toUpperCase();
    }

    ["protein", "veggies", "carbs", "fats"].forEach((macro) => {

      // Display recorded totals.
      document.getElementById(
        `weekly_stats_${weekday}_${macro}_recorded`
      ).textContent = day[macro];

      // Display goals.
      document.getElementById(
        `weekly_stats_${weekday}_${macro}_goal`
      ).textContent = dailyGoals[macro];

      // Find the macro evaluation element.
      const infoElement = document.getElementById(
        `weekly_stats_${weekday}_${infoSuffixes[macro]}_info`
      );

      // Display evaluation information.
      if (dateKey > today) {
        infoElement.textContent = "TBD";
      } else if (day.mealCount === 0) {
        infoElement.textContent = "No meals logged.";
      } else {
        const evaluation = evaluateMacro(
          macro,
          day[macro],
          dailyGoals[macro]
        );

        infoElement.textContent = evaluation.message;
      }
    });
  });
}

function resetNumberFields() {
  document.getElementById("protein").value = 0;
  document.getElementById("veggies").value = 0;
  document.getElementById("carbs").value = 0;
  document.getElementById("fats").value = 0;
}

function showMealForm() {
  mealFormOverlay.hidden = false;
  setUploadStatus("");
}

// Set the active user and load that user's meal entries.
async function selectUser(user) {
  currentUser = {
    id: user.id,
    name: user.name,
    timezone: user.timezone
  };

  userLoginSection.hidden = true;
  journalSection.hidden = false;
  journalTitle.textContent = `${currentUser.name}'s Food Journal`;
  activeUserLabel.textContent = `Currently viewing: ${currentUser.name}`;

  await loadEntries();
}

function setStatus(message, isError = false) {
  mealEntries.innerHTML = `<p class="${isError ? "error-message" : "status-message"}">${message}</p>`;
}

function setUpListeners() {
  loginForm.addEventListener("submit", loadJournal);

  mealForm.addEventListener("submit", logEntry);

  switchUserButton.addEventListener("click", switchUser);

  mealEntries.addEventListener("click", function (event) {


    const entryId = event.target.dataset.id;

    if (event.target.classList.contains("edit-button")) {
      console.debug("Editing meal:", entryId);
      editMeal(entryId);
      console.debug("Edited meal:", entryId);
      return;
    }

    if (event.target.classList.contains("delete-button")){
      console.debug("deleting meal:", entryId);
      deleteMeal(entryId);
      console.debug("deleted meal:", entryId);
      return;
    }

  });

  openMealFormButton.addEventListener("click", openMealForm);
  closeMealFormButton.addEventListener("click", closeMealForm);
}

function setUploadStatus(message, isError = false) {
  uploadStatus.textContent = message;
  uploadStatus.className = isError ? "upload-status error-message" : "upload-status status-message";
}

function switchUser() {
  currentUser = null;
  entries = [];

  journalTitle.textContent = "Food Journal.";
  journalSection.hidden = true;
  userLoginSection.hidden = false;
  mealForm.reset();
  resetNumberFields();
}

async function updateMeal(entryId){
  const mealData = {
    id: Number(entryId),
    user_id: currentUser.id,
    notes: document.getElementById("mealNotes").value,
    protein: Number(document.getElementById("protein").value || 0),
    veggies: Number(document.getElementById("veggies").value || 0),
    carbs: Number(document.getElementById("carbs").value || 0),
    fats: Number(document.getElementById("fats").value || 0)
  };

  saveMealButton.disabled = true;
  saveMealButton.textContent = "Saving Changes...";
  setUploadStatus("Updating meal...");

  try {
    await apiFetch(`${API_BASE}/meals.php`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(mealData)
    });

    await loadEntries();

    setUploadStatus("Meal updated successfully!");

    setTimeout(() => {
      closeMealForm();
    }, 1000);

  } catch (error) {
    setUploadStatus(`Could not update meal: ${error.message}`, true);

  } finally {
    saveMealButton.disabled = false;
    saveMealButton.textContent = "Save Changes";
  }
}

/**
 * Summary: Update all the user goal variables in the statistics area (top) of the page.
 */
function updateUserGoalStats(){
  //update display

  //IDK, re check this stuff starting here -- 
  //Top area 
  document.getElementById("dailyProteinGoal").textContent = dailyGoals.protein;
  //day stats area
  // Protein
  document.getElementById("dailyProteinTarget").textContent = dailyGoals.protein;
  // Veggies
  document.getElementById("dailyVeggiesTarget").textContent = dailyGoals.veggies;
  // Carbs
  document.getElementById("dailyCarbsTarget").textContent = dailyGoals.carbs;
  // Fats
  document.getElementById("dailyFatsTarget").textContent = dailyGoals.fats;
  //IDK, re check this stuff ending here -- 

  //Stats - current week stats - dynamic code
  // monday
  document.getElementById("weekly_stats_monday_protein_goal").textContent = dailyGoals.protein;
  document.getElementById("weekly_stats_monday_veggies_goal").textContent = dailyGoals.veggies;
  document.getElementById("weekly_stats_monday_carbs_goal").textContent = dailyGoals.carbs;
  document.getElementById("weekly_stats_monday_fats_goal").textContent = dailyGoals.fats;
  // tuesday
  document.getElementById("weekly_stats_tuesday_protein_goal").textContent = dailyGoals.protein;
  document.getElementById("weekly_stats_tuesday_veggies_goal").textContent = dailyGoals.veggies;
  document.getElementById("weekly_stats_tuesday_carbs_goal").textContent = dailyGoals.carbs;
  document.getElementById("weekly_stats_tuesday_fats_goal").textContent = dailyGoals.fats;

}