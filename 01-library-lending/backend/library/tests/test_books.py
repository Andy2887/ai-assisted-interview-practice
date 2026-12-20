from rest_framework.test import APITestCase

from .factories import make_book


class BookListTests(APITestCase):
    def test_books_are_listed_by_title(self):
        make_book("Neuromancer")
        make_book("Dune")
        make_book("Hyperion")

        response = self.client.get("/api/books/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([b["title"] for b in response.data], ["Dune", "Hyperion", "Neuromancer"])

    def test_available_filter_excludes_books_with_no_copies_left(self):
        make_book("Dune", copies=1)
        make_book("Hyperion", copies=1, available_copies=0)

        response = self.client.get("/api/books/?available=true")

        self.assertEqual([b["title"] for b in response.data], ["Dune"])
