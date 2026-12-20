from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Company, Job
from .serializers import CompanySerializer, JobDetailSerializer, JobSerializer


class CompanyListView(generics.ListAPIView):
    serializer_class = CompanySerializer
    queryset = Company.objects.order_by("name")


class JobListView(generics.ListAPIView):
    # TODO: search, filters, and pagination (see PROBLEM.md, Parts 1 and 2).
    serializer_class = JobSerializer
    queryset = Job.objects.select_related("company").order_by("-posted_at")


class JobDetailView(generics.RetrieveAPIView):
    serializer_class = JobDetailSerializer
    queryset = Job.objects.select_related("company")


class JobApplyView(APIView):
    def post(self, request, pk):
        # TODO: implement (see PROBLEM.md, Part 3).
        return Response({"detail": "Not implemented."}, status=status.HTTP_501_NOT_IMPLEMENTED)
