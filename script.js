// ================== PDF.JS WORKER CONFIGURATION ==================
if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
}

// ================== SKILL DATABASE ==================
const SKILL_DB = {
    "Programming Languages": [
        "Python", "JavaScript", "Java", "C++", "C#", "Go", "Rust", "R", "PHP", "Ruby", "Swift", "Kotlin", "TypeScript"
    ],
    "Web Development": [
        "HTML", "CSS", "React", "Angular", "Vue.js", "Node.js", "Express.js", "Django", "Flask", "Spring Boot"
    ],
    "Data & AI": [
        "SQL", "NoSQL", "MongoDB", "PostgreSQL", "MySQL", "Pandas", "NumPy", "Scikit-learn", "TensorFlow", "Keras",
        "PyTorch", "Matplotlib", "Seaborn", "Data Analysis", "Deep Learning", "Machine Learning", "NLP", "Computer Vision"
    ],
    "Cloud & DevOps": [
        "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes", "Terraform", "Jenkins", "CI/CD", "Linux"
    ],
    "Software Tools": [
        "Git", "GitHub", "Bitbucket", "JIRA", "Confluence", "VS Code", "IntelliJ", "Postman", "Figma"
    ],
    "Soft Skills": [
        "Communication", "Leadership", "Problem Solving", "Teamwork", "Time Management", "Creativity"
    ]
};

// ================== ATS SCORE LOGIC ==================
function calculateParseScore(text, skillsFound) {
    const sections = ["experience", "education", "skills", "contact", "summary", "objective"];
    const sectionHits = sections.filter(sec =>
        new RegExp(`\\b${sec}\\b`, 'i').test(text)
    ).length;

    const skillHits = skillsFound.length;
    const lengthPenalty = text.length < 200 ? 0.7 : (text.length > 5000 ? 0.9 : 1);

    return Math.min(100, Math.round(
        ((sectionHits * 2 + skillHits) * lengthPenalty) /
        (sections.length * 2 + 10) * 100
    ));
}

function calculateContentScore(text) {
    const filler = ["responsible for", "many", "lots of", "help", "participated", "assisted with"];
    let penalty = filler.reduce((acc, word) =>
        acc + (new RegExp(word, 'gi').test(text) ? 1 : 0), 0
    );

    const numbersCount = (text.match(/\d+/g) || []).length;
    const actionWords = ["achieved", "managed", "developed", "implemented", "increased", "reduced", "led"];
    const actionHits = actionWords.reduce((acc, word) =>
        acc + (new RegExp(word, 'gi').test(text) ? 1 : 0), 0
    );

    return Math.min(100, Math.max(0, 50 + numbersCount * 3 + actionHits * 5 - penalty * 8));
}

function calculateATSTotal(text, skillsFound) {
    const parseScore = calculateParseScore(text, skillsFound);
    const contentScore = calculateContentScore(text);

    return Math.round(parseScore * 0.6 + contentScore * 0.4);
}

// ================== CAREER MATCHING ==================
function analyzeSkills(skillsFound) {
    const careers = {
        "Data Scientist": ["Python", "SQL", "Machine Learning", "Pandas", "NumPy", "TensorFlow"],
        "Web Developer": ["HTML", "CSS", "JavaScript", "React", "Node.js"],
        "Cloud Engineer": ["AWS", "Azure", "Docker", "Kubernetes", "Terraform"],
        "Mobile Developer": ["Java", "Kotlin", "Swift", "React Native"],
        "DevOps Engineer": ["Linux", "CI/CD", "Jenkins", "Docker", "Kubernetes"],
        "UX/UI Designer": ["Figma", "User Research", "Wireframing", "Prototyping"]
    };

    const results = [];
    for (const career in careers) {
        const required = careers[career];
        const matched = required.filter(skill => skillsFound.includes(skill));
        const score = Math.floor((matched.length / required.length) * 100);
        results.push({
            career,
            score,
            missing: required.filter(s => !skillsFound.includes(s))
        });
    }

    return results.sort((a, b) => b.score - a.score);
}

// ================== RESUME PARSING ==================
function parseResumeText(text) {
    const found = [];
    for (const category in SKILL_DB) {
        for (const skill of SKILL_DB[category]) {
            if (new RegExp(`\\b${skill.replace(/\+/g, '\\+')}\\b`, 'i').test(text)) {
                found.push(skill);
            }
        }
    }

    // Remove duplicates
    return [...new Set(found)];
}

async function extractTextFromPDF(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument(arrayBuffer).promise;

        let text = '';
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            text += content.items.map(item => item.str).join(' ') + '\n';
        }

        return text;
    } catch (error) {
        console.error("PDF extraction error:", error);
        throw new Error("Failed to extract text from PDF. It might be a scanned image or protected file.");
    }
}

async function extractTextFromDOCX(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const result = await window.mammoth.extractRawText({ arrayBuffer });
        return result.value;
    } catch (error) {
        console.error("DOCX extraction error:", error);
        throw new Error("Failed to extract text from DOCX file. It might be corrupted.");
    }
}

// ================== FILE UPLOAD HANDLER ==================
async function handleUpload() {
    const fileInput = document.getElementById("resumeUpload");
    const loadingIndicator = document.getElementById("loading");

    if (!fileInput.files.length) {
        alert("Please upload a resume!");
        return;
    }

    const file = fileInput.files[0];
    let text = '';

    // Show loading indicator
    loadingIndicator.style.display = 'block';

    try {
        // Check if required libraries are loaded
        if (file.name.toLowerCase().endsWith('.pdf') && typeof pdfjsLib === 'undefined') {
            throw new Error("PDF library failed to load. Please refresh the page and try again.");
        }

        if (file.name.toLowerCase().endsWith('.docx') && typeof mammoth === 'undefined') {
            throw new Error("DOCX library failed to load. Please refresh the page and try again.");
        }

        // Extract text based on file type
        if (file.name.toLowerCase().endsWith('.pdf')) {
            text = await extractTextFromPDF(file);
        } else if (file.name.toLowerCase().endsWith('.docx')) {
            text = await extractTextFromDOCX(file);
        } else {
            // For .doc or .txt files
            text = await file.text();
        }

        if (!text || text.trim().length < 50) {
            throw new Error("The file appears to be empty or doesn't contain enough text. Please upload a valid resume.");
        }

        const skillsFound = parseResumeText(text);
        const atsScore = calculateATSTotal(text, skillsFound);
        const careerMatches = analyzeSkills(skillsFound);

        const analysis = {
            atsScore,
            extracted_skills: skillsFound,
            career_matches: careerMatches
        };

        console.log("Analysis result:", analysis);

        // Update the chatbot with resume data
        updateChatbotWithResumeData(analysis);

        localStorage.setItem("resumeData", JSON.stringify(analysis));
        window.location.href = "dashboard.html";

    } catch (error) {
        console.error("Error:", error);
        alert("Error processing file: " + error.message);
    } finally {
        // Hide loading indicator
        loadingIndicator.style.display = 'none';
    }
}

// ================== CHATBOT INTEGRATION ==================
function updateChatbotWithResumeData(analysis) {
    // Update the chatbot with the new resume data
    if (window.chatbot && typeof window.chatbot.setResumeData === 'function') {
        window.chatbot.setResumeData(analysis);
    }

    // Also save to localStorage for persistence
    localStorage.setItem("resumeData", JSON.stringify(analysis));
}

// ================== DASHBOARD LOADER ==================
document.addEventListener("DOMContentLoaded", () => {
    const data = JSON.parse(localStorage.getItem("resumeData"));
    if (!data) {
        if (document.getElementById("resumeScore")) {
            document.getElementById("resumeScore").innerText = "No resume data found. Please upload a resume first.";
        }
        return;
    }

    // Progress Bar for ATS Score
    if (document.getElementById("progressBar")) {
        const score = data.atsScore || 0;
        const progressBar = document.getElementById("progressBar");

        // Animate progress bar
        setTimeout(() => {
            progressBar.style.width = score + "%";
            progressBar.innerText = score + "%";
        }, 100);

        // Set score text with color coding
        const scoreElement = document.getElementById("resumeScore");
        scoreElement.innerText = "Your ATS Score: " + score + "/100";

        if (score >= 80) {
            scoreElement.className = "score-excellent";
            document.getElementById("scoreFeedback").innerHTML = "<p>Excellent! Your resume is well-optimized for ATS systems.</p>";
        } else if (score >= 60) {
            scoreElement.className = "score-good";
            document.getElementById("scoreFeedback").innerHTML = "<p>Good resume, but there's room for improvement in ATS optimization.</p>";
        } else {
            scoreElement.className = "score-poor";
            document.getElementById("scoreFeedback").innerHTML = "<p>Your resume needs significant improvements to perform well in ATS systems.</p>";
        }
    }

    // Skills List
    if (document.getElementById("skillList")) {
        const skills = data.extracted_skills || [];
        if (skills.length > 0) {
            document.getElementById("skillList").innerHTML =
                skills.map(skill => `<li>${skill}</li>`).join('');
        } else {
            document.getElementById("skillList").innerHTML =
                "<li>No skills detected. Your resume may not be in a parsable format.</li>";
        }
    }

    // Career Recommendations
    if (document.getElementById("careerList")) {
        const careerList = document.getElementById("careerList");
        const careers = data.career_matches || [];

        if (careers.length > 0) {
            careerList.innerHTML = '';
            careers.forEach(c => {
                const div = document.createElement("div");
                div.className = "career-item";

                let missingText = "None";
                if (c.missing && c.missing.length > 0) {
                    missingText = c.missing.join(", ");
                }

                div.innerHTML = `<strong>${c.career}</strong> - ${c.score}% match<br>
                      <span style="font-size: 0.9em;">Missing Skills: ${missingText}</span>`;
                careerList.appendChild(div);
            });
        } else {
            careerList.innerHTML = '<p>No career recommendations available. Skills may not have been detected.</p>';
        }
    }

    // Store resume data for chatbot
    window.resumeData = data;
});