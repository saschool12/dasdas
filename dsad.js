// ==UserScript==
// @name         Auto Answer Questions with Gemini API
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Read questions and answer automatically via Gemini API
// @match        *://*/*  // Adjust to your target site
// @grant        none
// ==/UserScript==

(async () => {
  // Your Gemini API credentials
  const GEMINI_API_KEY = 'YOUR_GEMINI_API_KEY'; // Replace with your Gemini API key
  const GEMINI_API_URL = 'https://api.gemini.com/your-endpoint'; // Replace with your Gemini API endpoint

  // Utility function to wait for an element
  async function waitForElement(selector, timeout = 10000, throwOnFail = true) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const el = document.querySelector(selector);
      if (el) return el;
      await new Promise(res => setTimeout(res, 500));
    }
    if (throwOnFail) throw new Error(`Element ${selector} not found`);
    return null;
  }

  async function extractQuestionData() {
    console.log('Starting question extraction...');
    try {
      // Wait for question text
      const questionTextEl = await waitForElement('#questionText .question-text-color', 5000, false);
      const questionText = questionTextEl ? questionTextEl.innerText.trim().replace(/\s+/g, ' ') : '';

      // Check for question image
      const questionImageEl = document.querySelector('img[data-testid="question-container-image"]');
      const questionImageUrl = questionImageEl ? questionImageEl.src : null;

      // Detect dropdowns
      const dropdowns = document.querySelectorAll('button.options-dropdown');
      if (dropdowns.length > 1) {
        console.log('Multiple dropdowns detected');
        return {
          questionText,
          questionImageUrl,
          questionType: 'dropdown',
          dropdowns: Array.from(dropdowns)
        };
      } else if (dropdowns.length === 1) {
        console.log('Single dropdown detected');
        return {
          questionText,
          questionImageUrl,
          questionType: 'dropdown',
          dropdown: dropdowns[0]
        };
      }

      // Detect equations
      if (document.querySelector('div[data-cy="equation-editor"]')) {
        console.log('Equation question detected');
        return {
          questionText,
          questionImageUrl,
          questionType: 'equation'
        };
      }

      // Detect drag and drop
      const droppableButtons = document.querySelectorAll('button.droppable-blank');
      const dragOptions = document.querySelectorAll('.drag-option');
      if (droppableButtons.length > 1 && dragOptions.length > 0) {
        console.log('Drag and drop question detected');
        return {
          questionText,
          questionImageUrl,
          questionType: 'dragdrop',
          droppables: Array.from(droppableButtons),
          options: Array.from(dragOptions)
        };
      }

      // Detect match order
      const matchContainer = document.querySelector('.match-order-options-container');
      if (matchContainer) {
        console.log('Match order question detected');
        return {
          questionText,
          questionImageUrl,
          questionType: 'match_order'
        };
      }

      // Open-ended
      const openEnded = document.querySelector('textarea[data-cy="open-ended-textarea"]');
      if (openEnded) {
        console.log('Open-ended question detected');
        return {
          questionText,
          questionImageUrl,
          questionType: 'open_ended',
          answerElement: openEnded
        };
      }

      // Multiple choice
      const optionsEls = document.querySelectorAll('.option.is-selectable');
      if (optionsEls.length > 0) {
        const isMSQ = Array.from(optionsEls).some(el => el.classList.contains('is-msq'));
        const options = Array.from(optionsEls).map(el => ({ text: el.innerText.trim(), element: el }));
        console.log(`Multiple choice detected: ${isMSQ ? 'MSQ' : 'Single choice'}`);
        return {
          questionText,
          questionImageUrl,
          questionType: isMSQ ? 'multiple_choice' : 'single_choice',
          options
        };
      }

      console.log('Question type not recognized.');
      return null;
    } catch (err) {
      console.error('Error extracting question data:', err);
      return null;
    }
  }

  // Connect to Gemini API
  async function fetchAnswerFromGemini(questionData) {
    try {
      const response = await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GEMINI_API_KEY}`,
        },
        body: JSON.stringify({ question: questionData }),
      });
      if (!response.ok) {
        console.error('Gemini API error:', response.statusText);
        return null;
      }
      const data = await response.json();
      // Assume the answer is in data.answer
      return data.answer || null;
    } catch (error) {
      console.error('Error calling Gemini API:', error);
      return null;
    }
  }

  async function getAIAnswer(quizData) {
    console.log('Sending question to Gemini API...');
    const answer = await fetchAnswerFromGemini(quizData);
    console.log('Received answer:', answer);
    return answer;
  }

  async function applyAnswer(answer, quizData) {
    if (!answer || !quizData) return;
    console.log('Applying answer:', answer);

    switch (quizData.questionType) {
      case 'single_choice':
      case 'multiple_choice':
        for (const option of quizData.options) {
          if (option.text === answer) {
            option.element.click();
            console.log('Selected option:', option.text);
            break;
          }
        }
        break;

      case 'dropdown':
        if (quizData.dropdown) {
          quizData.dropdown.click();
          await new Promise(res => setTimeout(res, 500));
          const options = Array.from(document.querySelectorAll('.options-dropdown-menu .option'));
          const match = options.find(opt => opt.innerText.trim() === answer);
          if (match) {
            match.click();
            console.log('Selected dropdown option:', answer);
          }
        }
        break;

      case 'open_ended':
        if (quizData.answerElement) {
          quizData.answerElement.value = answer;
          quizData.answerElement.dispatchEvent(new Event('input', { bubbles: true }));
          console.log('Filled open-ended answer');
        }
        break;

      case 'dragdrop':
        console.log('Drag and drop answer logic not implemented.');
        break;

      case 'match_order':
        console.log('Match order answer logic not implemented.');
        break;

      case 'equation':
        console.log('Equation question, manual intervention needed.');
        break;

      default:
        console.log('Unknown question type.');
        break;
    }
  }

  async function solveQuestion() {
    console.log('Starting question solving...');
    const data = await extractQuestionData();
    if (!data) {
      console.log('No question data found.');
      return;
    }
    const answer = await getAIAnswer(data);
    if (answer) {
      await applyAnswer(answer, data);
      console.log('Answer applied.');
    } else {
      console.log('No answer received.');
    }
  }

  // Run the solving function
  await solveQuestion();

})();
