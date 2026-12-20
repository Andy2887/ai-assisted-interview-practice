from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Book, Loan, Member
from .serializers import BookSerializer, LoanCreateSerializer, LoanSerializer, MemberSerializer
from .services import LoanError, checkout_book, overdue_loans, return_book


class BookListView(generics.ListAPIView):
    serializer_class = BookSerializer

    def get_queryset(self):
        queryset = Book.objects.order_by("title")
        if self.request.query_params.get("available") == "true":
            queryset = queryset.filter(available_copies__gt=0)
        return queryset


class MemberListView(generics.ListAPIView):
    queryset = Member.objects.order_by("name")
    serializer_class = MemberSerializer


class LoanListCreateView(generics.ListCreateAPIView):
    serializer_class = LoanSerializer

    def get_queryset(self):
        queryset = Loan.objects.select_related("book", "member").order_by("-borrowed_on", "-id")
        member_id = self.request.query_params.get("member")
        if member_id:
            queryset = queryset.filter(member_id=member_id)
        if self.request.query_params.get("active") == "true":
            queryset = queryset.filter(returned_on__isnull=True)
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = LoanCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            loan = checkout_book(**serializer.validated_data)
        except LoanError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(LoanSerializer(loan).data, status=status.HTTP_201_CREATED)


class LoanReturnView(APIView):
    def post(self, request, pk):
        loan = get_object_or_404(Loan.objects.select_related("book", "member"), pk=pk)
        try:
            return_book(loan)
        except LoanError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(LoanSerializer(loan).data)


class OverdueLoanListView(generics.ListAPIView):
    serializer_class = LoanSerializer

    def get_queryset(self):
        return overdue_loans()
