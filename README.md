[![Gradebook GPA calculator with a sample GPA of 3.54](cover.svg)](https://salemio.github.io/gpa-calculator/)

# Gradebook

**[Open the GPA calculator ↗](https://salemio.github.io/gpa-calculator/)**

See how a grade change affects your semester GPA and cumulative estimate. Start with the editable example, paste your courses, or import a screenshot. Everything runs in your browser.

## Try it

1. Change a grade in the example and watch the GPA update. Choose **View calculation** to check the math.
2. Choose **Upload screenshot** or drop in a PNG, JPG, or WebP. For a multi-semester Banner table, include Subject, Final Grade, Attempted Hours, and Term.
3. Pick **All semesters** to review the detected groups. Check the names, credits, and grades before importing. OCR can misread a course code or a plus or minus sign.
4. For a cumulative projection, enter your GPA and GPA hours from **before the earliest included semester**. Leave them blank if you already imported every course.

You can also copy these sample rows into **Paste text**.

~~~text
Subject	Course Title	Final Grade	Attempted Hours	Term
ART 210, S1	Ceramics	A	3.000	Fall 2024
MUS 230, S2	Composition	B+	2.000	Fall 2024
HIS 111, S1	World History	B	3.000	Spring 2024
~~~

## How the numbers work

Each course contributes its grade value multiplied by its credit hours. Gradebook divides the total quality points by the total graded hours. The combined result uses the underlying courses, so a four-credit class has twice the weight of a two-credit class.

| Example course | Credits | Grade | Quality points |
| --- | ---: | :---: | ---: |
| Web Development | 4 | A | 16.00 |
| Statistics | 3 | B+ | 9.99 |
| Design Studio | 3 | A− | 11.01 |
| Public Speaking | 3 | B | 9.00 |
| **Total** | **13** | **3.54 GPA** | **46.00** |

Blank grades, withdrawals, pass grades, incomplete courses and zero-credit rows are excluded. An F counts toward GPA hours and earns zero points. Repeated attempts are kept for review. Use **Exclude** when your school replaces a grade. Set your grade values under **Grading scale**.

The [University of Illinois Registrar](https://www.registrar.illinois.edu/courses-grades/calculate-your-gpa/) describes the weighted calculation. Your institution's grading and rounding rules determine your official GPA.

## Privacy and offline use

Course entries and preferences are stored in the current browser. Use **Clear all** on a shared device. Screenshots are processed locally and discarded when the import window closes. Gradebook has no login, backend, or analytics.

A lightweight reader handles clear tables offline. For harder images, the browser can fetch the [English recognition model](https://github.com/naptha/tessdata) from jsDelivr and cache it locally. Only the model is downloaded. The screenshot stays on the device. The advanced reader uses [Tesseract.js Core](https://github.com/naptha/tesseract.js-core) under [Apache 2.0](TESSERACT-LICENSE.txt).

## Run locally

Download the repository, unzip it, and open **index.html** in a modern browser. No build is required. To run the tests with Node.js 20 or newer, use the following command.

~~~sh
node --test gradebook.test.cjs
~~~

The calculation engine lives in **gpa.js**. **terms.js** parses semester tables, and **scan.js** coordinates both recognition engines. After changing **reader-worker.js**, run the following commands to regenerate the bundled OCR engine.

~~~sh
npm install
npm run build:ocr
~~~
