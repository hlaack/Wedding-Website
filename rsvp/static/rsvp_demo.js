// RSVP DEMO MODE
// The static (GitHub Pages) copy of the site has no server or database, so this
// script stands in for the Django RSVP views using made-up guests. Nothing is
// sent anywhere; choices only live in this browser tab's sessionStorage.

const DEMO_PASSWORD = "demo2026";

const DEMO_FAMILIES = [
    { id: "smith-1", name: "Smith", people: ["Casey Smith", "Jordan Smith", "Riley Smith"] },
    { id: "smith-2", name: "Smith", people: ["Morgan Smith", "Taylor Smith"] },
    { id: "garcia", name: "Garcia", people: ["Alex Garcia", "Sam Garcia"] },
];

//HANDLE DEMO STATE

function loadState() {
    try {
        return JSON.parse(sessionStorage.getItem("rsvp_demo")) || {};
    }
    catch {
        return {};
    }
}

function saveState(state) {
    try {
        sessionStorage.setItem("rsvp_demo", JSON.stringify(state));
    }
    catch {
        // Storage blocked (private window etc.); the demo still walks through, it just forgets.
    }
}

function findFamily(id) {
    return DEMO_FAMILIES.find(family => family.id === id);
}

function goTo(url) {
    const page = document.getElementById("page");
    if (page) {
        page.classList.remove("loaded");
        page.classList.add("fade-out");
    }
    setTimeout(() => { window.location.href = url; }, 500);
}

function showErrors(form, messages) {
    let errors = document.querySelector(".form-errors");
    if (!errors) {
        errors = document.createElement("div");
        errors.className = "form-errors";
        form.after(errors);
    }
    errors.replaceChildren(...messages.map(text => {
        const p = document.createElement("p");
        p.className = "error-message";
        p.textContent = text;
        return p;
    }));
}

function addDemoNotice() {
    const notice = document.createElement("div");
    notice.className = "demo_notice";
    notice.innerHTML =
        "<p><strong>Demo mode:</strong> this is a portfolio copy of our wedding site. " +
        "RSVPs aren't saved anywhere.</p>" +
        "<p>Try the password <code>" + DEMO_PASSWORD + "</code>, then the last name " +
        "<strong>Smith</strong> (two families) or <strong>Garcia</strong>.</p>";

    const thumbnail = document.querySelector(".content .thumbnail");
    if (thumbnail) {
        thumbnail.after(notice);
    }
}

//HANDLE EACH RSVP STEP

function passwordStep(state) {
    if (state.authenticated) {
        window.location.replace("rsvp.html");
        return;
    }

    const form = document.querySelector(".password_form");
    form.addEventListener("submit", e => {
        e.preventDefault();
        if (form.password_entry.value.trim() === DEMO_PASSWORD) {
            state.authenticated = true;
            saveState(state);
            goTo("rsvp.html");
        }
        else {
            showErrors(form, ["Incorrect password. Please try again."]);
        }
    });
}

function lookupStep(state) {
    const form = document.querySelector(".rsvp_form");
    form.addEventListener("submit", e => {
        e.preventDefault();

        const lastName = form.entered_last_name.value.trim();
        const email = form.entered_email.value.trim();
        const phoneDigits = form.entered_phone_num.value.replace(/\D/g, "");

        const problems = [];
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
            problems.push("Enter a valid email address.");
        }
        if (phoneDigits.length !== 10 && !(phoneDigits.length === 11 && phoneDigits.startsWith("1"))) {
            problems.push("Enter a valid phone number.");
        }
        if (problems.length) {
            showErrors(form, problems);
            return;
        }

        const families = DEMO_FAMILIES.filter(family => family.name.toLowerCase() === lastName.toLowerCase());
        if (families.length === 0) {
            showErrors(form, ["We couldn't find your information. Please check your entry and try again."]);
        }
        else if (families.length > 1) {
            goTo("rsvp_family_select.html?last_name=" + encodeURIComponent(lastName));
        }
        else {
            goTo("rsvp_select.html?family_id=" + families[0].id);
        }
    });
}

function familySelectStep() {
    const lastName = new URLSearchParams(window.location.search).get("last_name") || "";
    const families = DEMO_FAMILIES.filter(family => family.name.toLowerCase() === lastName.toLowerCase());
    if (families.length === 0) {
        window.location.replace("rsvp.html");
        return;
    }

    // Mirrors the radio list rendered by rsvp_family_select.html.
    const list = document.querySelector(".rsvp_mult_family_select_region ul");
    families.forEach(family => {
        const li = document.createElement("li");
        const label = document.createElement("label");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "family_id";
        radio.value = family.id;
        radio.required = true;

        const name = document.createElement("strong");
        name.textContent = family.name;

        const firstNames = family.people.slice(0, 2).map(person => person.split(" ")[0]);
        label.append(radio, " ", name, " – ( " + firstNames.join(", ") + " )");
        li.append(label);
        list.append(li);
    });

    const form = document.querySelector(".rsvp_form");
    form.addEventListener("submit", e => {
        e.preventDefault();
        goTo("rsvp_select.html?family_id=" + form.family_id.value);
    });
}

function personSelectStep(state) {
    const family = findFamily(new URLSearchParams(window.location.search).get("family_id"));
    if (!family) {
        window.location.replace("rsvp.html");
        return;
    }

    const attending = (state.attending && state.attending[family.id]) || [];

    document.querySelector(".rsvp_entry_confirmation").textContent =
        "We've received your request. Here are the invited members of the " + family.name +
        " family! Ensure you select all who are attending. Don't worry, you can come back later!";

    // Mirrors the checkbox markup Django renders for RsvpPersonSelectForm.
    const choices = document.getElementById("id_people");
    family.people.forEach((person, i) => {
        const wrapper = document.createElement("div");
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.name = "people";
        box.value = person;
        box.className = "check";
        box.id = "id_people_" + i;
        box.checked = attending.includes(person);
        label.htmlFor = box.id;
        label.append(box, " " + person);
        wrapper.append(label);
        choices.append(wrapper);
    });

    const form = document.querySelector(".rsvp_form");
    form.addEventListener("submit", e => {
        e.preventDefault();
        state.attending = state.attending || {};
        state.attending[family.id] = [...form.querySelectorAll("input[name=people]:checked")].map(box => box.value);
        saveState(state);
        goTo("rsvp_confirmation.html");
    });
}

document.addEventListener("DOMContentLoaded", () => {
    const state = loadState();
    const step = window.location.pathname.split("/").pop() || "index.html";

    // Every step after the password page requires "logging in", like the real site.
    if (step !== "password_entry.html" && !state.authenticated) {
        window.location.replace("password_entry.html");
        return;
    }

    addDemoNotice();

    if (step === "password_entry.html") {
        passwordStep(state);
    }
    else if (step === "rsvp.html") {
        lookupStep(state);
    }
    else if (step === "rsvp_family_select.html") {
        familySelectStep();
    }
    else if (step === "rsvp_select.html") {
        personSelectStep(state);
    }
});
