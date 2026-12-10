
const dataBox = document.querySelector(".dataBox");
const searchBox = document.querySelector(".searchBox");
const form = document.querySelector("form");
const noticeShow = document.querySelector(".noticeShow");

// Skeleton loader
const skeletonLoading = `
  <div class="bg-[#8EA8C3]/30 border-2 border-[#8EA8C3] rounded-2xl p-6 flex gap-5 items-center animate-pulse max-w-xl">
    <div class="w-20 h-20 rounded-full bg-[#8EA8C3]/60"></div>

    <div class="flex-1 space-y-3">
      <div class="w-1/3 h-5 bg-[#8EA8C3]/60 rounded"></div>
      <div class="w-1/2 h-4 bg-[#8EA8C3]/60 rounded"></div>

      <div class="flex gap-3">
        <div class="w-24 h-3 bg-[#8EA8C3]/60 rounded"></div>
        <div class="w-20 h-3 bg-[#8EA8C3]/60 rounded"></div>
        <div class="w-28 h-3 bg-[#8EA8C3]/60 rounded"></div>
      </div>
    </div>
  </div>
`;

// Escape HTML to prevent XSS
function escapeHTML(value = "") {
  const entities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return String(value).replace(/[&<>"']/g, (char) => entities[char]);
}

// Validate external URLs
function safeURL(value) {
  try {
    const url = new URL(value);

    if (url.protocol === "https:" || url.protocol === "http:") {
      return escapeHTML(url.href);
    }

    return "";
  } catch {
    return "";
  }
}

// Render GitHub user information
function renderUserData(data) {
  const avatarURL = safeURL(data.avatar_url);
  const blogURL = data.blog ? safeURL(data.blog) : "";

  return `
    <div class="max-w-2xl mx-auto bg-[#8EA8C3]/30 border-2 border-[#8EA8C3] rounded-2xl p-6 text-[#1E2B38]">

      <div class="flex items-start gap-6">

        ${
          avatarURL
            ? `<img
                src="${avatarURL}"
                alt="${escapeHTML(data.login)}'s avatar"
                class="w-20 h-20 rounded-full border-2 border-[#F47321] object-cover"
              />`
            : ""
        }

        <div class="flex-1 space-y-2">

          <div>
            <h2 class="text-2xl font-bold">
              ${escapeHTML(data.name || "No Name")}
            </h2>

            <p class="text-[#1E2B38]/70">
              @${escapeHTML(data.login)}
            </p>

            <p class="text-sm text-[#1E2B38]/80 mt-1">
              ${escapeHTML(data.bio || "No bio provided.")}
            </p>
          </div>

          <div class="flex flex-wrap gap-x-6 text-sm text-[#1E2B38]/80 mt-2">

            <p>
              <span class="font-semibold text-[#1E2B38]">Public Repos:</span>
              ${Number(data.public_repos)}
            </p>

            <p>
              <span class="font-semibold text-[#1E2B38]">Followers:</span>
              ${Number(data.followers)}
            </p>

            <p>
              <span class="font-semibold text-[#1E2B38]">Following:</span>
              ${Number(data.following)}
            </p>

            <p>
              <span class="font-semibold text-[#1E2B38]">Location:</span>
              ${escapeHTML(data.location || "Unknown")}
            </p>

          </div>

          <div class="flex flex-wrap gap-x-6 text-sm text-[#1E2B38]/80">

            <p>
              <span class="font-semibold text-[#1E2B38]">Company:</span>
              ${escapeHTML(data.company || "N/A")}
            </p>

            <p>
              <span class="font-semibold text-[#1E2B38]">Blog:</span>

              ${
                blogURL
                  ? `<a
                      href="${blogURL}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-[#1E2B38] underline decoration-[#F47321] decoration-2 underline-offset-2 hover:decoration-4 break-all"
                    >
                      ${escapeHTML(data.blog)}
                    </a>`
                  : "N/A"
              }
            </p>

          </div>

          <a
            href="${safeURL(data.html_url)}"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-block mt-3 font-semibold text-[#1E2B38] underline decoration-[#F47321] underline-offset-4"
          >
            View GitHub Profile ↗
          </a>

        </div>
      </div>
    </div>
  `;
}

// Fetch GitHub user data
async function getUserData(username) {
  const response = await fetch(
    `https://api.github.com/users/${encodeURIComponent(username)}`
  );

  // Display API rate limit information
  const remaining = response.headers.get("X-RateLimit-Remaining");

  if (remaining !== null) {
    noticeShow.textContent =
      `GitHub allows 60 requests per hour. You have ${remaining} request(s) remaining.`;
  }

  // Handle unsuccessful responses
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("GitHub user not found.");
    }

    if (response.status === 403 || response.status === 429) {
      const reset = response.headers.get("X-RateLimit-Reset");

      const resetTime = reset
        ? new Date(Number(reset) * 1000).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "later";

      throw new Error(`Rate limit reached. Try again after ${resetTime}.`);
    }

    throw new Error("Something went wrong. Please try again.");
  }

  return response.json();
}

// Handle form submission
let latestRequest = 0;

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = searchBox.value.trim();

  // Validate input
  if (!username) {
    dataBox.textContent = "Please enter a GitHub username.";
    return;
  }

  // Identify the latest request
  const requestId = ++latestRequest;

  // Show loading animation
  dataBox.innerHTML = skeletonLoading;

  try {
    const data = await getUserData(username);

    // Ignore outdated requests
    if (requestId !== latestRequest) return;

    dataBox.innerHTML = renderUserData(data);

  } catch (error) {
    // Ignore outdated request errors
    if (requestId !== latestRequest) return;

    console.error(error);

    dataBox.textContent =
      error.name === "TypeError"
        ? "Network error. Please check your internet connection."
        : error.message;
  }
});
