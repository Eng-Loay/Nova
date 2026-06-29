/**
 * ===========================================
 * Language Detection Utility
 * ===========================================
 * Detects the language of customer messages
 * and matches it with company's supported languages
 */

import { logger } from '../config/logger.js';

/**
 * Detect language from text using simple heuristics
 * Enhanced to support many languages and always respond in customer's language
 */
export function detectLanguage(text) {
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return 'ar'; // Default to Arabic
  }

  const cleanText = text.trim();

  // Arabic detection: Check for Arabic characters
  const arabicRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const hasArabic = arabicRegex.test(cleanText);
  
  // Hebrew detection
  const hebrewRegex = /[\u0590-\u05FF]/;
  const hasHebrew = hebrewRegex.test(cleanText);

  // Chinese detection (Simplified & Traditional)
  const chineseRegex = /[\u4E00-\u9FFF\u3400-\u4DBF]/;
  const hasChinese = chineseRegex.test(cleanText);

  // Japanese detection (Hiragana, Katakana, Kanji)
  const japaneseRegex = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
  const hasJapanese = japaneseRegex.test(cleanText);
  const hasHiraganaKatakana = /[\u3040-\u309F\u30A0-\u30FF]/.test(cleanText);

  // Korean detection (Hangul)
  const koreanRegex = /[\uAC00-\uD7AF\u1100-\u11FF]/;
  const hasKorean = koreanRegex.test(cleanText);

  // Russian/Cyrillic detection
  const russianRegex = /[\u0400-\u04FF]/;
  const hasRussian = russianRegex.test(cleanText);

  // Thai detection
  const thaiRegex = /[\u0E00-\u0E7F]/;
  const hasThai = thaiRegex.test(cleanText);

  // Hindi/Devanagari detection
  const hindiRegex = /[\u0900-\u097F]/;
  const hasHindi = hindiRegex.test(cleanText);

  // Turkish detection
  const turkishRegex = /[ğĞıİöÖüÜşŞçÇ]/;
  const hasTurkish = turkishRegex.test(cleanText);

  // Portuguese detection
  const portugueseRegex = /[ãõÃÕáàâéêíóôúç]/i;
  const hasPortuguese = portugueseRegex.test(cleanText);

  // Italian detection
  const italianRegex = /[àèéìíîòóùú]/i;
  const hasItalian = italianRegex.test(cleanText);

  // Dutch detection
  const dutchRegex = /[ĳĲ]/;
  const hasDutch = dutchRegex.test(cleanText);

  // Polish detection
  const polishRegex = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
  const hasPolish = polishRegex.test(cleanText);

  // Greek detection
  const greekRegex = /[\u0370-\u03FF]/;
  const hasGreek = greekRegex.test(cleanText);

  // Vietnamese detection
  const vietnameseRegex = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
  const hasVietnamese = vietnameseRegex.test(cleanText);

  // Indonesian/Malay detection (uses Latin but with specific patterns)
  const indonesianWords = /\b(dan|yang|di|ini|itu|untuk|dengan|tidak|dari|ke|pada|adalah|saya|anda|kami|mereka|bisa|akan|sudah|belum|juga|atau|tetapi|karena|jika|mau|ada|apa|siapa|bagaimana|mengapa|kapan|dimana|terima kasih|selamat|halo)\b/i;
  const hasIndonesian = indonesianWords.test(cleanText);

  // English detection: Check for Latin characters
  const englishRegex = /[a-zA-Z]/;
  const hasEnglish = englishRegex.test(cleanText);

  // French detection: Check for French-specific characters
  const frenchRegex = /[àâäéèêëïîôùûüÿçœæ]/i;
  const hasFrench = frenchRegex.test(cleanText);

  // German detection: Check for German-specific characters
  const germanRegex = /[äöüßÄÖÜ]/;
  const hasGerman = germanRegex.test(cleanText);

  // Spanish detection: Check for Spanish-specific characters
  const spanishRegex = /[ñáéíóúüÑÁÉÍÓÚÜ¿¡]/;
  const hasSpanish = spanishRegex.test(cleanText);

  // Count characters of each type for better accuracy
  const arabicCount = (cleanText.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const englishCount = (cleanText.match(/[a-zA-Z]/g) || []).length;

  // Priority-based language detection (non-Latin scripts first)
  
  // Arabic
  if (hasArabic && arabicCount > englishCount) {
    return 'ar';
  }

  // Hebrew
  if (hasHebrew) {
    return 'he';
  }

  // Japanese (check for Hiragana/Katakana first to distinguish from Chinese)
  if (hasHiraganaKatakana || (hasJapanese && !hasChinese)) {
    return 'ja';
  }

  // Korean
  if (hasKorean) {
    return 'ko';
  }

  // Chinese
  if (hasChinese) {
    return 'zh';
  }

  // Russian/Cyrillic
  if (hasRussian) {
    return 'ru';
  }

  // Thai
  if (hasThai) {
    return 'th';
  }

  // Hindi
  if (hasHindi) {
    return 'hi';
  }

  // Greek
  if (hasGreek) {
    return 'el';
  }

  // Vietnamese
  if (hasVietnamese) {
    return 'vi';
  }

  // Polish
  if (hasPolish) {
    return 'pl';
  }

  // Turkish
  if (hasTurkish) {
    return 'tr';
  }

  // Portuguese
  if (hasPortuguese) {
    return 'pt';
  }

  // French
  if (hasFrench) {
    return 'fr';
  }

  // German
  if (hasGerman) {
    return 'de';
  }

  // Spanish
  if (hasSpanish) {
    return 'es';
  }

  // Italian
  if (hasItalian) {
    return 'it';
  }

  // Indonesian/Malay
  if (hasIndonesian) {
    return 'id';
  }

  // Default to English for Latin script without special characters
  if (hasEnglish) {
    return 'en';
  }

  // Default to Arabic if no clear match
  return 'ar';
}

/**
 * Get the best matching language from company's supported languages
 * UPDATED: Now always returns the detected language to respond in customer's language
 * @param {string} detectedLanguage - The detected language from customer message
 * @param {string[]} supportedLanguages - Array of language codes supported by company (ignored now)
 * @returns {string} - The detected language code (always matches customer's language)
 */
export function getBestLanguageMatch(detectedLanguage, supportedLanguages = []) {
  // Always respond in the customer's detected language regardless of company settings
  // This ensures the bot speaks whatever language the customer uses
  logger.info(`Responding in customer's language: ${detectedLanguage} (company supported: [${supportedLanguages.join(', ')}])`);
  return detectedLanguage;
}

/**
 * Parse botLanguages from company data
 * @param {string|object} botLanguages - JSON string or array
 * @returns {string[]} - Array of language codes
 */
export function parseBotLanguages(botLanguages) {
  if (!botLanguages) {
    return ['ar']; // Default
  }

  if (Array.isArray(botLanguages)) {
    return botLanguages;
  }

  if (typeof botLanguages === 'string') {
    try {
      const parsed = JSON.parse(botLanguages);
      return Array.isArray(parsed) ? parsed : ['ar'];
    } catch (e) {
      logger.warn('Failed to parse botLanguages, using default Arabic');
      return ['ar'];
    }
  }

  return ['ar'];
}

/**
 * Detect and match language for a customer message
 * @param {string} messageText - Customer message text
 * @param {object} company - Company object with botLanguages
 * @returns {string} - Language code to use for response
 */
export function detectAndMatchLanguage(messageText, company) {
  const detectedLang = detectLanguage(messageText);
  const supportedLangs = parseBotLanguages(company?.botLanguages);
  const matchedLang = getBestLanguageMatch(detectedLang, supportedLangs);
  
  logger.info(`Language detection: detected=${detectedLang}, supported=[${supportedLangs.join(', ')}], matched=${matchedLang}`);
  
  return matchedLang;
}


