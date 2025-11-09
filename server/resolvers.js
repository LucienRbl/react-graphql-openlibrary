import { GraphQLError } from "graphql";

export const resolvers = {
  Query: {
    getBookById: async (parent, args, context, info) => {
      try {
        const response = await fetch(
          `https://openlibrary.org/books/${args.id}.json`
        );
        const data = await response.json();
        if (!data || data.error) {
          throw new GraphQLError(data.error);
        }
        return data;
      } catch (error) {
        throw new GraphQLError(error);
      }
    },

    getBookByISBN: async (parent, args, context, info) => {
      try {
        const response = await fetch(
          `https://openlibrary.org/isbn/${args.isbn}.json`
        );
        const data = await response.json();
        if (!data || data.error) {
          throw new GraphQLError(data.error);
        }
        return data;
      } catch (error) {
        throw new GraphQLError(error);
      }
    },

    getAuthorById: async (parent, args, context, info) => {
      try {
        const response = await fetch(
          `https://openlibrary.org/authors/${args.id}.json`
        );
        const data = await response.json();
        if (!data || data.error) {
          throw new GraphQLError(data.error);
        }
        return data;
      } catch (error) {
        throw new GraphQLError(error);
      }
    },

    searchBooks: async (parent, args, context, info) => {
      try {
        const baseUrl = "https://openlibrary.org/search.json";
        const params = new URLSearchParams();

        if (args.query) params.append("q", args.query);
        if (args.title) params.append("title", args.title);
        if (args.subject) params.append("subject", args.subject);
        if (args.author) params.append("author", args.author);
        params.append("limit", args.limit ?? 20);
        if (args.page) params.append("page", args.page);

        const url = `${baseUrl}?${params.toString()}`;
        console.log("Search URL:", url);
        const response = await fetch(url);
        const data = await response.json();

        if (!data || data.error) {
          throw new GraphQLError(data.error || "Error fetching search results");
        }

        return data.docs.map((doc) => ({
          key: doc.key?.replace("/works/", "").replace("/books/", ""),
          title: doc.title,
          authors:
            doc.author_name?.map((name, i) => ({
              author: {
                key: doc.author_key ? doc.author_key[i] : null,
                name,
              },
            })) || [],
          first_publish_year: doc.first_publish_year,
          cover_i: doc.cover_i,
          has_fulltext: doc.has_fulltext,
          edition_count: doc.edition_count,
          ia: doc.ia,
          public_scan_b: doc.public_scan_b,
        }));
      } catch (error) {
        throw new GraphQLError(error);
      }
    },
  },

  Book: {
    authors: async (parent, args, context, info) => {
      if (!parent.authors || !Array.isArray(parent.authors)) return [];

      const requestedFields = info.fieldNodes[0].selectionSet.selections.map(
        (sel) => sel.name.value
      );

      const onlyNeedsName =
        requestedFields.length === 1 && requestedFields.includes("name");

      // If only `name` is requested, just return what we already may have from search results.
      if (onlyNeedsName || !parent.authors) {
        return parent.authors.map((a) => a.author) || [];
      }

      //Implement caching here for author data to avoid redundant fetches
      if (!context.authorCache) {
        context.authorCache = new Map();
      }

      const validAuthors = parent.authors.filter(
        (a) => a && a.author && a.author.key
      );

      return Promise.all(
        validAuthors.map(async (authorRef) => {
          try {
            const id = authorRef.author.key.replace("/authors/", "");

            // Check cache first
            if (context.authorCache.has(id)) {
              return context.authorCache.get(id);
            }

            const response = await fetch(
              `https://openlibrary.org/authors/${id}.json`
            );
            if (!response.ok) throw new Error(response.statusText);
            const data = await response.json();

            // Store in cache
            context.authorCache.set(id, data);

            return data;
          } catch (error) {
            console.error("Error fetching author:", error);
            return null;
          }
        })
      ).then((authors) => authors.filter(Boolean));
    },
  },
};
