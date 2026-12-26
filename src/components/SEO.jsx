import { useEffect } from 'react';
import { getBrandInfo, getBrandOrigin } from '../config/brandConfig';

const SEO = ({
  title,
  description,
  keywords,
  canonical,
  schema,
  image,
  type = 'website',
  robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  siteName,
}) => {
  useEffect(() => {
    const brand = getBrandInfo();
    const brandOrigin = getBrandOrigin();

    // 1. Update document title
    if (title) {
      document.title = title;
    }

    const upsertMeta = (attr, attrVal, contentVal) => {
      let element = document.querySelector(`meta[${attr}="${attrVal}"]`);
      if (contentVal) {
        if (!element) {
          element = document.createElement('meta');
          element.setAttribute(attr, attrVal);
          document.head.appendChild(element);
        }
        element.setAttribute('content', contentVal);
      } else if (element) {
        element.remove();
      }
    };

    // 2. Update meta description, keywords, robots, theme-color
    if (description) {
      upsertMeta('name', 'description', description);
    }
    if (keywords) {
      upsertMeta('name', 'keywords', keywords);
    }
    if (robots) {
      upsertMeta('name', 'robots', robots);
    }
    upsertMeta('name', 'theme-color', brand.themeColor);
    upsertMeta('name', 'author', siteName || brand.name);

    // 3. Update canonical link
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    const resolvedCanonical =
      canonical ||
      `${brandOrigin}${window.location.pathname === '/' ? '/' : window.location.pathname}`;
    canonicalLink.setAttribute('href', resolvedCanonical);

    // 4. Update Open Graph and Twitter Meta Tags
    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:site_name', siteName || brand.name);

    if (title) {
      upsertMeta('property', 'og:title', title);
      upsertMeta('name', 'twitter:title', title);
    }

    if (description) {
      upsertMeta('property', 'og:description', description);
      upsertMeta('name', 'twitter:description', description);
    }

    upsertMeta('property', 'og:url', resolvedCanonical);
    upsertMeta('name', 'twitter:url', resolvedCanonical);

    const resolvedImage = image || `${brandOrigin}/android-chrome-512x512.png`;
    upsertMeta('property', 'og:image', resolvedImage);
    upsertMeta('name', 'twitter:image', resolvedImage);

    // 5. Update JSON-LD schema script
    let schemaScript = document.getElementById('ozo-page-schema');
    if (schema) {
      if (!schemaScript) {
        schemaScript = document.createElement('script');
        schemaScript.id = 'ozo-page-schema';
        schemaScript.type = 'application/ld+json';
        document.head.appendChild(schemaScript);
      }
      schemaScript.textContent = JSON.stringify(schema);
    } else if (schemaScript) {
      schemaScript.remove();
    }

    return () => {
      const currentSchemaScript = document.getElementById('ozo-page-schema');
      if (currentSchemaScript) {
        currentSchemaScript.remove();
      }
    };
  }, [title, description, keywords, canonical, schema, image, type, robots, siteName]);

  return null;
};

export default SEO;
