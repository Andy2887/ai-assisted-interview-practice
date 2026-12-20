from django.urls import path

from . import views

urlpatterns = [
    path("books/", views.BookListView.as_view(), name="book-list"),
    path("members/", views.MemberListView.as_view(), name="member-list"),
    path("loans/", views.LoanListCreateView.as_view(), name="loan-list"),
    path("loans/overdue/", views.OverdueLoanListView.as_view(), name="loan-overdue"),
    path("loans/<int:pk>/return/", views.LoanReturnView.as_view(), name="loan-return"),
]
